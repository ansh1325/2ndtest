import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { ReportActionsClient } from "@/components/ReportActionsClient";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { scanReports, workspaces } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `Consent Mode v2 Audit Report — ${slug.split("-")[0] || "Domain"}`,
    description: "Live Google Consent Mode v2, script-order, and pre-consent tracker leak audit report.",
  };
}

export default async function PublicReportPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  await ensureSchemaReady();

  const rows = await db
    .select()
    .from(scanReports)
    .where(eq(scanReports.slug, slug))
    .limit(1);

  const report = rows[0];
  if (!report) {
    notFound();
  }

  let whiteLabel = false;
  if (report.workspaceId) {
    const ws = await db
      .select({ whiteLabel: workspaces.whiteLabel })
      .from(workspaces)
      .where(eq(workspaces.id, report.workspaceId))
      .limit(1);
    whiteLabel = Boolean(ws[0]?.whiteLabel);
  }

  return (
    <div className="flex min-h-screen flex-col">
      {!whiteLabel && <Navbar />}
      <main id="main-content" className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                Consent Mode v2 &amp; Privacy Leak Report
              </p>
              <h1 className="mt-1 text-2xl font-extrabold text-[#0F2942]">{report.hostname}</h1>
              <p className="mt-1 text-xs text-[#475569]">
                Target: <span className="font-mono">{report.targetUrl}</span> &bull; CMP: {report.cmpDetected}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="tabular-nums text-4xl font-extrabold text-[#0F2942]">{report.score}/100</p>
              <span
                className={`mt-1 inline-block rounded-full px-3 py-0.5 text-xs font-bold uppercase ${
                  report.verdict === "pass"
                    ? "bg-[#ECFDF5] text-[#065F46]"
                    : report.verdict === "warn"
                      ? "bg-[#FFFBEB] text-[#92400E]"
                      : "bg-[#FEF2F2] text-[#991B1B]"
                }`}
              >
                {report.verdict}
              </span>
              <div className="mt-3">
                <ReportActionsClient />
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "ad_storage", ok: report.hasAdStorage },
              { label: "analytics_storage", ok: report.hasAnalyticsStorage },
              { label: "ad_user_data", ok: report.hasAdUserData },
              { label: "ad_personalization", ok: report.hasAdPersonalization },
            ].map((item) => (
              <div
                key={item.label}
                className={`rounded-lg border p-3 ${
                  item.ok
                    ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                    : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                }`}
              >
                <p className="font-mono text-xs font-semibold">{item.label}</p>
                <p className="mt-1 text-xs font-bold">{item.ok ? "Present" : "Missing"}</p>
              </div>
            ))}
          </div>

          <h2 className="mt-8 text-lg font-bold text-[#0F2942]">Audit Findings</h2>
          <ul className="mt-3 space-y-3">
            {report.findings.map((finding) => (
              <li key={finding.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div className="flex items-start gap-3">
                  {finding.severity === "pass" ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#047857]" aria-hidden="true" />
                  ) : finding.severity === "warn" ? (
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{finding.title}</p>
                    <p className="mt-1 text-sm text-[#475569]">{finding.detail}</p>
                    <p className="mt-1 text-xs font-medium text-[#0F766E]">Remediation: {finding.remediation}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {!whiteLabel && (
            <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-xl border border-[#CCFBF1] bg-[#F0FDFA] p-5 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-bold text-[#0F2942]">Consent Signals Verified by ConsentPulse</p>
                <p className="mt-0.5 text-xs text-[#475569]">
                  Run an instant Google Consent Mode v2 &amp; pre-consent tracker audit on your own site for free.
                </p>
              </div>
              <Link
                href={`/?url=${encodeURIComponent(report.targetUrl)}#scanner`}
                className="rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B5E]"
              >
                Re-Scan This Domain
              </Link>
            </div>
          )}
        </div>
      </main>
      {!whiteLabel && <Footer />}
    </div>
  );
}
