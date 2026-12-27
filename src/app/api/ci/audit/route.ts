import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { sites, workspaces } from "@/db/schema";
import { verifySecretBearerHeader } from "@/lib/cron-auth";
import { analyzeHtmlConsent } from "@/lib/scanner";
import { isValidUuid } from "@/lib/security";
import { normalizeAndValidateTargetUrl, SsrfBlockedError } from "@/lib/ssrf";
import { persistScanReport } from "@/lib/workspace-service";

const CiAuditSchema = z.object({
  workspaceId: z.string(),
  siteId: z.string().optional(),
  targetUrl: z.string().trim().min(3).max(2048),
  html: z.string().min(1).max(500_000),
  gpcSupported: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const auth = verifySecretBearerHeader(req, "CI_INGEST_SECRET");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = CiAuditSchema.safeParse(body);
  if (!parsed.success || !isValidUuid(parsed.data.workspaceId)) {
    return NextResponse.json({ error: "Valid workspaceId, targetUrl, and html snapshot required" }, { status: 400 });
  }

  let validatedUrl: URL;
  try {
    validatedUrl = normalizeAndValidateTargetUrl(parsed.data.targetUrl);
  } catch (err) {
    if (err instanceof SsrfBlockedError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Invalid targetUrl" }, { status: 400 });
  }

  await ensureSchemaReady();
  const ws = await db
    .select({
      id: workspaces.id,
      plan: workspaces.plan,
      subscriptionStatus: workspaces.subscriptionStatus,
      trialEndsAt: workspaces.trialEndsAt,
    })
    .from(workspaces)
    .where(eq(workspaces.id, parsed.data.workspaceId))
    .limit(1);

  if (!ws[0]) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  const { resolveWorkspaceEntitlement } = await import("@/lib/plans");
  if (!resolveWorkspaceEntitlement(ws[0]).active) {
    return NextResponse.json(
      { error: "Workspace 14-day trial expired. Upgrade required for CI audit ingestion.", code: "TRIAL_EXPIRED" },
      { status: 402 },
    );
  }

  let verifiedSiteId: string | null = null;
  if (parsed.data.siteId !== undefined) {
    if (!isValidUuid(parsed.data.siteId)) {
      return NextResponse.json({ error: "Site not found" }, { status: 404 });
    }
    const siteRow = await db
      .select({ id: sites.id })
      .from(sites)
      .where(and(eq(sites.id, parsed.data.siteId), eq(sites.workspaceId, parsed.data.workspaceId)))
      .limit(1);
    if (!siteRow[0]) {
      return NextResponse.json({ error: "Site not found" }, { status: 404 });
    }
    verifiedSiteId = siteRow[0].id;
  }

  // Strictly compute compliance booleans from actual HTML — never hardcoded true
  const audit = analyzeHtmlConsent(
    parsed.data.html,
    validatedUrl.toString(),
    [],
    Boolean(parsed.data.gpcSupported),
  );

  const report = await persistScanReport({
    audit,
    workspaceId: parsed.data.workspaceId,
    siteId: verifiedSiteId,
    source: "ci",
  });

  return NextResponse.json(
    {
      reportId: report.id,
      reportSlug: report.slug,
      audit,
    },
    { status: 201 },
  );
}
