import { and, asc, eq, gt, inArray, or } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { sites, workspaces } from "@/db/schema";
import { verifySecretBearerHeader } from "@/lib/cron-auth";
import { resolveWorkspaceEntitlement } from "@/lib/plans";
import { runLiveConsentScan } from "@/lib/scanner";
import { persistScanReport } from "@/lib/workspace-service";

export const dynamic = "force-dynamic";

async function handleMonitorCron(req: NextRequest) {
  const auth = verifySecretBearerHeader(req, "CRON_SECRET");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  await ensureSchemaReady();
  const now = new Date();
  const rawCandidates = await db
    .select({
      id: sites.id,
      workspaceId: sites.workspaceId,
      url: sites.url,
      hostname: sites.hostname,
      plan: workspaces.plan,
      subscriptionStatus: workspaces.subscriptionStatus,
      trialEndsAt: workspaces.trialEndsAt,
    })
    .from(sites)
    .innerJoin(workspaces, eq(sites.workspaceId, workspaces.id))
    .where(
      or(
        and(eq(workspaces.subscriptionStatus, "active"), inArray(workspaces.plan, ["solo", "agency", "scale"])),
        and(eq(workspaces.subscriptionStatus, "trialing"), gt(workspaces.trialEndsAt, now)),
      ),
    )
    .orderBy(asc(sites.lastScannedAt), asc(sites.createdAt))
    .limit(12);

  const candidates = rawCandidates.filter((row) => resolveWorkspaceEntitlement(row).active);

  const batchSize = 3;
  const results: Array<{ siteId: string; hostname: string; status: string; score?: number }> = [];

  for (let i = 0; i < candidates.length; i += batchSize) {
    const batch = candidates.slice(i, i + batchSize);
    const settled = await Promise.allSettled(
      batch.map(async (site) => {
        const audit = await runLiveConsentScan(site.url, { timeoutMs: 4000 });
        await persistScanReport({
          audit,
          workspaceId: site.workspaceId,
          siteId: site.id,
          source: "cron",
        });
        return { siteId: site.id, hostname: site.hostname, status: "scanned", score: audit.score };
      }),
    );

    for (let j = 0; j < settled.length; j++) {
      const item = settled[j];
      const site = batch[j];
      if (item.status === "fulfilled") {
        results.push(item.value);
      } else {
        results.push({
          siteId: site.id,
          hostname: site.hostname,
          status: `failed: ${item.reason instanceof Error ? item.reason.message : "unknown"}`,
        });
      }
    }
  }

  return NextResponse.json({ processed: results.length, results }, { status: 200 });
}

export async function POST(req: NextRequest) {
  return handleMonitorCron(req);
}

export async function GET(req: NextRequest) {
  return handleMonitorCron(req);
}
