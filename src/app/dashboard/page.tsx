import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/DashboardClient";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { auditLedger, scanReports, sites } from "@/db/schema";
import { getSessionContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Workspace Dashboard",
  description: "Manage monitored domains, run Consent Mode v2 audits, and view your compliance ledger.",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ url?: string }>;
}) {
  const session = await getSessionContext();
  if (!session) {
    redirect("/login");
  }

  const params = await searchParams;
  const initialUrl = typeof params.url === "string" ? params.url.trim().slice(0, 2048) : "";

  await ensureSchemaReady();

  const [siteRows, reportRows, ledgerRows] = await Promise.all([
    db
      .select()
      .from(sites)
      .where(eq(sites.workspaceId, session.workspaceId))
      .orderBy(desc(sites.createdAt)),
    db
      .select()
      .from(scanReports)
      .where(eq(scanReports.workspaceId, session.workspaceId))
      .orderBy(desc(scanReports.createdAt))
      .limit(10),
    db
      .select()
      .from(auditLedger)
      .where(eq(auditLedger.workspaceId, session.workspaceId))
      .orderBy(desc(auditLedger.createdAt))
      .limit(5),
  ]);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar authenticated workspaceName={session.workspaceName} />
      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <DashboardClient
          workspace={{
            id: session.workspaceId,
            name: session.workspaceName,
            plan: session.plan,
            subscriptionStatus: session.subscriptionStatus,
            trialEndsAt: session.trialEndsAt,
            trialActive: session.trialActive,
            trialDaysRemaining: session.trialDaysRemaining,
            maxSites: session.maxSites,
            whiteLabel: session.whiteLabel,
          }}
          userEmail={session.email}
          initialUrl={initialUrl}
          initialSites={siteRows.map((s) => ({
            id: s.id,
            name: s.name,
            url: s.url,
            hostname: s.hostname,
            cmpDetected: s.cmpDetected,
            lastScore: s.lastScore,
            lastStatus: s.lastStatus,
            lastScannedAt: s.lastScannedAt ? s.lastScannedAt.toISOString() : null,
          }))}
          initialReports={reportRows.map((r) => ({
            id: r.id,
            slug: r.slug,
            hostname: r.hostname,
            score: r.score,
            verdict: r.verdict,
            cmpDetected: r.cmpDetected,
            source: r.source,
            createdAt: r.createdAt.toISOString(),
          }))}
          initialLedger={ledgerRows.map((l) => ({
            id: l.id,
            eventType: l.eventType,
            prevHash: l.prevHash,
            eventHash: l.eventHash,
            createdAt: l.createdAt.toISOString(),
          }))}
        />
      </main>
      <Footer />
    </div>
  );
}
