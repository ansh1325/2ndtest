import crypto from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { auditLedger, scanReports, sites, workspaces } from "@/db/schema";
import { resolveWorkspaceEntitlement } from "./plans";
import type { ConsentAuditResult } from "./scanner";
import { sha256Hex, workspaceAdvisoryLockKeys } from "./security";
import { normalizeAndValidateTargetUrl } from "./ssrf";

export class QuotaExceededError extends Error {
  readonly maxSites: number;
  constructor(maxSites: number) {
    super(`Workspace domain quota reached (${maxSites} monitored domains max on current plan).`);
    this.name = "QuotaExceededError";
    this.maxSites = maxSites;
  }
}

export class TrialExpiredError extends Error {
  constructor() {
    super("Your 14-day free trial has ended. Activate a paid plan to continue adding and scanning domains.");
    this.name = "TrialExpiredError";
  }
}

export class DuplicateSiteError extends Error {
  constructor(url: string) {
    super(`Domain URL ${url} is already monitored in this workspace.`);
    this.name = "DuplicateSiteError";
  }
}

export async function appendAuditLedgerEntry(
  workspaceId: string,
  eventType: string,
  payload: Record<string, unknown>,
): Promise<{ id: string; prevHash: string; eventHash: string }> {
  await ensureSchemaReady();
  const [k1, k2] = workspaceAdvisoryLockKeys(workspaceId);
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${k1}, ${k2})`);
    return appendAuditLedgerTx(tx, workspaceId, eventType, payload);
  });
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function appendAuditLedgerTx(
  tx: DbTx,
  workspaceId: string,
  eventType: string,
  payload: Record<string, unknown>,
): Promise<{ id: string; prevHash: string; eventHash: string }> {
  const previous = await tx
    .select({ eventHash: auditLedger.eventHash })
    .from(auditLedger)
    .where(eq(auditLedger.workspaceId, workspaceId))
    .orderBy(desc(auditLedger.createdAt), desc(auditLedger.id))
    .limit(1);

  const prevHash = previous[0]?.eventHash ?? "GENESIS";
  const id = crypto.randomUUID();
  const payloadJson = JSON.stringify(payload);
  const eventHash = sha256Hex(`${prevHash}:${workspaceId}:${eventType}:${payloadJson}:${id}`);

  await tx.insert(auditLedger).values({
    id,
    workspaceId,
    eventType,
    payloadJson,
    prevHash,
    eventHash,
  });

  return { id, prevHash, eventHash };
}

export async function createMonitoredSiteAtomic(params: {
  workspaceId: string;
  name: string;
  url: string;
}) {
  await ensureSchemaReady();
  const parsedUrl = normalizeAndValidateTargetUrl(params.url);
  const normalizedUrl = parsedUrl.toString();
  const hostname = parsedUrl.hostname.toLowerCase();
  const [k1, k2] = workspaceAdvisoryLockKeys(params.workspaceId);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${k1}, ${k2})`);

    const wsRows = await tx
      .select({
        plan: workspaces.plan,
        subscriptionStatus: workspaces.subscriptionStatus,
        trialEndsAt: workspaces.trialEndsAt,
        maxSites: workspaces.maxSites,
      })
      .from(workspaces)
      .where(eq(workspaces.id, params.workspaceId))
      .limit(1);

    const ws = wsRows[0];
    if (!ws) {
      throw new Error("Workspace not found");
    }

    const entitlement = resolveWorkspaceEntitlement(ws);
    if (!entitlement.active) {
      throw new TrialExpiredError();
    }

    const existing = await tx
      .select({ id: sites.id, url: sites.url })
      .from(sites)
      .where(eq(sites.workspaceId, params.workspaceId));

    if (existing.some((item) => item.url === normalizedUrl)) {
      throw new DuplicateSiteError(hostname);
    }

    if (existing.length >= ws.maxSites) {
      throw new QuotaExceededError(ws.maxSites);
    }

    const inserted = await tx
      .insert(sites)
      .values({
        workspaceId: params.workspaceId,
        name: params.name.trim() || hostname,
        url: normalizedUrl,
        hostname,
        lastStatus: "pending",
      })
      .returning();

    const site = inserted[0];

    await appendAuditLedgerTx(tx, params.workspaceId, "SITE_ADDED", {
      siteId: site.id,
      hostname: site.hostname,
      url: site.url,
    });

    return site;
  });
}

export async function persistScanReport(params: {
  audit: ConsentAuditResult;
  workspaceId?: string | null;
  siteId?: string | null;
  source?: "web" | "cron" | "ci";
}) {
  await ensureSchemaReady();
  const cleanHost = params.audit.hostname.replace(/[^a-z0-9.-]/gi, "-").slice(0, 28);
  const slug = `${cleanHost}-${crypto.randomBytes(6).toString("hex")}`;

  if (params.workspaceId) {
    const [k1, k2] = workspaceAdvisoryLockKeys(params.workspaceId);
    const workspaceId = params.workspaceId;
    return db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${k1}, ${k2})`);

      const inserted = await tx
        .insert(scanReports)
        .values({
          slug,
          workspaceId,
          siteId: params.siteId ?? null,
          targetUrl: params.audit.targetUrl,
          hostname: params.audit.hostname,
          score: params.audit.score,
          verdict: params.audit.verdict,
          consentModeV2Present: params.audit.consentModeV2Present,
          consentOrderValid: params.audit.consentOrderValid,
          hasAdStorage: params.audit.hasAdStorage,
          hasAnalyticsStorage: params.audit.hasAnalyticsStorage,
          hasAdUserData: params.audit.hasAdUserData,
          hasAdPersonalization: params.audit.hasAdPersonalization,
          hasWaitForUpdate: params.audit.hasWaitForUpdate,
          cmpDetected: params.audit.cmpDetected,
          preConsentTrackers: params.audit.preConsentTrackers,
          findings: params.audit.findings,
          gpcSupported: params.audit.gpcSupported,
          privacyPolicyUrl: params.audit.privacyPolicyUrl,
          insecureCookiesCount: params.audit.insecureCookiesCount,
          source: params.source ?? "web",
        })
        .returning();

      const report = inserted[0];

      if (params.siteId) {
        await tx
          .update(sites)
          .set({
            cmpDetected: params.audit.cmpDetected,
            lastScore: params.audit.score,
            lastStatus: params.audit.verdict,
            lastScannedAt: new Date(),
          })
          .where(and(eq(sites.id, params.siteId), eq(sites.workspaceId, workspaceId)));
      }

      await appendAuditLedgerTx(tx, workspaceId, "SCAN_COMPLETED", {
        reportId: report.id,
        hostname: report.hostname,
        score: report.score,
        verdict: report.verdict,
        source: params.source ?? "web",
      });

      return report;
    });
  }

  const inserted = await db
    .insert(scanReports)
    .values({
      slug,
      workspaceId: null,
      siteId: null,
      targetUrl: params.audit.targetUrl,
      hostname: params.audit.hostname,
      score: params.audit.score,
      verdict: params.audit.verdict,
      consentModeV2Present: params.audit.consentModeV2Present,
      consentOrderValid: params.audit.consentOrderValid,
      hasAdStorage: params.audit.hasAdStorage,
      hasAnalyticsStorage: params.audit.hasAnalyticsStorage,
      hasAdUserData: params.audit.hasAdUserData,
      hasAdPersonalization: params.audit.hasAdPersonalization,
      hasWaitForUpdate: params.audit.hasWaitForUpdate,
      cmpDetected: params.audit.cmpDetected,
      preConsentTrackers: params.audit.preConsentTrackers,
      findings: params.audit.findings,
      gpcSupported: params.audit.gpcSupported,
      privacyPolicyUrl: params.audit.privacyPolicyUrl,
      insecureCookiesCount: params.audit.insecureCookiesCount,
      source: params.source ?? "web",
    })
    .returning();

  return inserted[0];
}
