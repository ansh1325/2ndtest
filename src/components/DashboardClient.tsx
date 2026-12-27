"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Copy, CreditCard, ExternalLink, LogOut, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";

export interface DashboardSite {
  id: string;
  name: string;
  url: string;
  hostname: string;
  cmpDetected: string | null;
  lastScore: number | null;
  lastStatus: string;
  lastScannedAt: string | null;
}

export interface DashboardReport {
  id: string;
  slug: string;
  hostname: string;
  score: number;
  verdict: string;
  cmpDetected: string;
  source: string;
  createdAt: string;
}

export interface DashboardLedgerItem {
  id: string;
  eventType: string;
  prevHash: string;
  eventHash: string;
  createdAt: string;
}

interface DashboardClientProps {
  workspace: {
    id: string;
    name: string;
    plan: string;
    subscriptionStatus: "trialing" | "active" | "expired" | "canceled";
    trialEndsAt: string | null;
    trialActive: boolean;
    trialDaysRemaining: number;
    maxSites: number;
    whiteLabel: boolean;
  };
  userEmail: string;
  initialUrl?: string;
  initialSites: DashboardSite[];
  initialReports: DashboardReport[];
  initialLedger: DashboardLedgerItem[];
}

function deriveHostBrand(rawUrl: string): string {
  try {
    const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    return new URL(normalized).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

export function DashboardClient({
  workspace,
  userEmail,
  initialUrl = "",
  initialSites,
  initialReports,
  initialLedger,
}: DashboardClientProps) {
  const router = useRouter();
  const [sites, setSites] = useState<DashboardSite[]>(initialSites);
  const validPrefill = /^https?:\/\//i.test(initialUrl) ? initialUrl : "";
  const [siteName, setSiteName] = useState(() => (validPrefill ? deriveHostBrand(validPrefill) : ""));
  const [siteUrl, setSiteUrl] = useState(validPrefill);
  const [adding, setAdding] = useState(false);
  const [scanningId, setScanningId] = useState<string | null>(null);
  const [sweepingAll, setSweepingAll] = useState(false);
  const [checkingOutPlan, setCheckingOutPlan] = useState<string | null>(null);
  const [copiedFix, setCopiedFix] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const addSite = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAdding(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/sites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: siteName, url: siteUrl }),
      });
      const data = (await res.json()) as { site?: DashboardSite; error?: string };
      if (!res.ok || !data.site) {
        setError(data.error || "Could not add domain.");
        return;
      }
      setSites((prev) => [data.site!, ...prev]);
      setSiteName("");
      setSiteUrl("");
      setNotice(`Added ${data.site.hostname} to continuous monitoring.`);
      router.refresh();
    } catch {
      setError("Network error while adding domain.");
    } finally {
      setAdding(false);
    }
  };

  const scanSite = async (site: DashboardSite) => {
    setScanningId(site.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: site.url, siteId: site.id }),
      });
      const data = (await res.json()) as {
        error?: string;
        reportSlug?: string;
        audit?: { score: number; verdict: string; cmpDetected: string };
      };
      if (!res.ok || !data.audit) {
        setError(data.error || "Scan failed.");
        return;
      }
      setSites((prev) =>
        prev.map((s) =>
          s.id === site.id
            ? {
                ...s,
                lastScore: data.audit!.score,
                lastStatus: data.audit!.verdict,
                cmpDetected: data.audit!.cmpDetected,
                lastScannedAt: new Date().toISOString(),
              }
            : s,
        ),
      );
      setNotice(`Completed live audit for ${site.hostname}: ${data.audit.score}/100`);
      router.refresh();
    } catch {
      setError("Network error while running scan.");
    } finally {
      setScanningId(null);
    }
  };

  const deleteSite = async (id: string) => {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/sites/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setError(data.error || "Could not remove domain.");
        return;
      }
      setSites((prev) => prev.filter((s) => s.id !== id));
      router.refresh();
    } catch {
      setError("Network error while removing domain.");
    }
  };

  const sweepAllSites = async () => {
    if (sites.length === 0) return;
    setSweepingAll(true);
    setError(null);
    setNotice(null);
    let completed = 0;
    for (const site of sites) {
      try {
        const res = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: site.url, siteId: site.id }),
        });
        const data = (await res.json()) as {
          error?: string;
          audit?: { score: number; verdict: string; cmpDetected: string };
        };
        if (!res.ok || !data.audit) {
          setError(data.error || `Sweep stopped on ${site.hostname}.`);
          break;
        }
        completed++;
        setSites((prev) =>
          prev.map((s) =>
            s.id === site.id
              ? {
                  ...s,
                  lastScore: data.audit!.score,
                  lastStatus: data.audit!.verdict,
                  cmpDetected: data.audit!.cmpDetected,
                  lastScannedAt: new Date().toISOString(),
                }
              : s,
          ),
        );
      } catch {
        setError(`Network error while sweeping ${site.hostname}.`);
        break;
      }
    }
    if (completed > 0) {
      setNotice(`Completed drift sweep across ${completed} monitored ${completed === 1 ? "domain" : "domains"}.`);
      router.refresh();
    }
    setSweepingAll(false);
  };

  const quickUpgrade = async (plan: "solo" | "agency" | "scale") => {
    setCheckingOutPlan(plan);
    setError(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error || "Unable to open checkout right now.");
        return;
      }
      window.location.assign(data.url);
    } catch {
      setError("Network error while creating checkout session.");
    } finally {
      setCheckingOutPlan(null);
    }
  };

  const openPortal = async () => {
    setError(null);
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error || "No active billing customer portal found yet.");
        return;
      }
      window.location.assign(data.url);
    } catch {
      setError("Unable to open billing portal.");
    }
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const embedCode = workspace.whiteLabel
    ? `<aside aria-label="Privacy Verification" style="font-family:system-ui,sans-serif;font-size:12px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;display:inline-flex;gap:8px;align-items:center;background:#fff;color:#0f172a;">\n  <strong>Consent Mode v2 Signals Verified</strong>\n</aside>`
    : `<aside aria-label="Privacy Verification" style="font-family:system-ui,sans-serif;font-size:12px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;display:inline-flex;gap:8px;align-items:center;background:#fff;color:#0f172a;">\n  <strong>Consent Mode v2 Verified</strong>\n  <a href="https://consentpulse.app/#scanner" style="color:#0f766e;font-weight:600;">Powered by ConsentPulse</a>\n</aside>`;

  const scoredSites = sites.filter((s) => s.lastScore !== null);
  const avgScore =
    scoredSites.length > 0
      ? Math.round(scoredSites.reduce((sum, s) => sum + (s.lastScore ?? 0), 0) / scoredSites.length)
      : null;
  const alertCount = sites.filter((s) => s.lastStatus === "critical" || s.lastStatus === "warn").length;

  return (
    <div className="space-y-8">
      {/* 14-Day Free Trial / Subscription Status Ribbon */}
      {!workspace.trialActive ? (
        <div
          role="alert"
          className="flex flex-col justify-between gap-4 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-5 sm:flex-row sm:items-center"
        >
          <div>
            <p className="text-sm font-bold text-[#92400E]">
              Your 14-Day Free Trial Has Ended — Activate a Plan to Continue Monitoring
            </p>
            <p className="mt-1 text-xs text-[#78350F]">
              Existing scan history remains readable below. Select a plan to resume adding domains, live sweeps, and daily drift cron alerts.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["solo", "agency", "scale"] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                disabled={checkingOutPlan === tier}
                onClick={() => void quickUpgrade(tier)}
                className="rounded-lg bg-[#0F2942] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173B5E] disabled:opacity-60"
              >
                {checkingOutPlan === tier
                  ? "Opening..."
                  : tier === "solo"
                    ? "Activate Solo ($29/mo)"
                    : tier === "agency"
                      ? "Activate Agency ($69/mo)"
                      : "Activate Scale ($149/mo)"}
              </button>
            ))}
          </div>
        </div>
      ) : workspace.subscriptionStatus === "trialing" ? (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#CCFBF1] bg-[#F0FDFA] p-4 sm:flex-row sm:items-center">
          <div className="text-sm text-[#0F2942]">
            <span className="inline-block rounded-full bg-[#0F766E] px-2.5 py-0.5 text-xs font-bold text-white">
              14-DAY FREE TRIAL
            </span>{" "}
            <strong className="ml-1 tabular-nums">{workspace.trialDaysRemaining}</strong>{" "}
            {workspace.trialDaysRemaining === 1 ? "day" : "days"} remaining &bull; Up to{" "}
            <span className="tabular-nums font-semibold">{workspace.maxSites}</span> domains monitored free before billing starts.
          </div>
          <Link
            href="/pricing"
            className="w-fit rounded-lg border border-[#0F766E] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#ECFDF5]"
          >
            Choose Post-Trial Plan
          </Link>
        </div>
      ) : null}

      {/* Header Summary */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
            Workspace &bull;{" "}
            {workspace.subscriptionStatus === "active"
              ? `${workspace.plan.toUpperCase()} PLAN (ACTIVE)`
              : workspace.trialActive
                ? `14-DAY TRIAL (${workspace.trialDaysRemaining}D LEFT)`
                : "TRIAL ENDED"}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#0F2942]">{workspace.name}</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Signed in as <strong className="break-all text-[#0F172A]">{userEmail}</strong> &bull;{" "}
            <span className="tabular-nums font-semibold text-[#0F2942]">
              {sites.length} / {workspace.maxSites}
            </span>{" "}
            domains monitored {workspace.whiteLabel ? "• White-Label Enabled" : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {sites.length > 0 && workspace.trialActive && (
            <button
              type="button"
              disabled={sweepingAll}
              onClick={() => void sweepAllSites()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D655E] disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {sweepingAll ? "Sweeping..." : "Scan All Sites"}
            </button>
          )}
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B5E]"
          >
            <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
            Upgrade Plan
          </Link>
          <button
            type="button"
            onClick={() => void openPortal()}
            className="rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2942] hover:bg-[#F1F5F9]"
          >
            Billing Portal
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs font-semibold text-[#475569]">Domain Quota</p>
          <p className="mt-1 tabular-nums text-2xl font-extrabold text-[#0F2942]">
            {sites.length} / {workspace.maxSites}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs font-semibold text-[#475569]">Average Compliance Score</p>
          <p className="mt-1 tabular-nums text-2xl font-extrabold text-[#0F766E]">
            {avgScore !== null ? `${avgScore}/100` : "Pending"}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs font-semibold text-[#475569]">Signal / Leak Alerts</p>
          <p className={`mt-1 tabular-nums text-2xl font-extrabold ${alertCount > 0 ? "text-[#991B1B]" : "text-[#065F46]"}`}>
            {alertCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs font-semibold text-[#475569]">Billing State</p>
          <p className="mt-1 text-lg font-extrabold text-[#0F2942]">
            {workspace.subscriptionStatus === "active"
              ? "Paid Active"
              : workspace.trialActive
                ? `Trial (${workspace.trialDaysRemaining}d)`
                : "Payment Required"}
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-sm text-[#065F46]">
          {notice}
        </div>
      )}

      {/* Add Monitored Domain Form */}
      <section aria-labelledby="add-domain-heading" className="rounded-2xl border border-[#CBD5E1] bg-white p-6">
        <h2 id="add-domain-heading" className="text-lg font-bold text-[#0F2942]">
          Add Domain to Continuous Monitor
        </h2>
        <form onSubmit={addSite} className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="site-name" className="block text-xs font-semibold text-[#334155]">
              Client / Brand Name
            </label>
            <input
              id="site-name"
              name="name"
              type="text"
              required
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder="Acme Storefront"
              className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-2 focus:outline-[#0F766E]"
            />
          </div>
          <div>
            <label htmlFor="site-url" className="block text-xs font-semibold text-[#334155]">
              Domain URL
            </label>
            <input
              id="site-url"
              name="url"
              type="text"
              required
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
              placeholder="https://example.com"
              className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-2 focus:outline-[#0F766E]"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={adding}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D655E] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {adding ? "Adding..." : "Add Domain"}
            </button>
          </div>
        </form>
      </section>

      {/* Monitored Domains List */}
      <section aria-labelledby="monitored-sites-heading" className="rounded-2xl border border-[#CBD5E1] bg-white p-6">
        <h2 id="monitored-sites-heading" className="text-lg font-bold text-[#0F2942]">
          Monitored Domains
        </h2>
        {sites.length === 0 ? (
          <p className="mt-3 text-sm text-[#475569]">
            No domains monitored yet. Add your first URL above to track Consent Mode v2 script order and pixel leaks.
          </p>
        ) : (
          <div
            tabIndex={0}
            aria-label="Monitored domains table"
            className="mt-4 overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-[#0F766E]"
          >
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] text-xs uppercase text-[#475569]">
                <tr>
                  <th className="py-3 pr-4 font-semibold">Site</th>
                  <th className="py-3 pr-4 font-semibold">CMP</th>
                  <th className="py-3 pr-4 font-semibold">Score</th>
                  <th className="py-3 pr-4 font-semibold">Status</th>
                  <th className="py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {sites.map((site) => (
                  <tr key={site.id}>
                    <td className="py-3.5 pr-4">
                      <p className="font-semibold text-[#0F172A]">{site.name}</p>
                      <p className="font-mono text-xs text-[#475569]">{site.hostname}</p>
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-[#334155]">{site.cmpDetected || "Pending"}</td>
                    <td className="py-3.5 pr-4 font-bold tabular-nums text-[#0F2942]">
                      {site.lastScore !== null ? `${site.lastScore}/100` : "—"}
                    </td>
                    <td className="py-3.5 pr-4">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                          site.lastStatus === "pass"
                            ? "bg-[#ECFDF5] text-[#065F46]"
                            : site.lastStatus === "warn"
                              ? "bg-[#FFFBEB] text-[#92400E]"
                              : site.lastStatus === "critical"
                                ? "bg-[#FEF2F2] text-[#991B1B]"
                                : "bg-[#F1F5F9] text-[#475569]"
                        }`}
                      >
                        {site.lastStatus}
                      </span>
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={sweepingAll || scanningId === site.id}
                          onClick={() => void scanSite(site)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F2942] hover:bg-[#F1F5F9] disabled:opacity-50"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          {scanningId === site.id ? "Scanning..." : "Scan Now"}
                        </button>
                        <button
                          type="button"
                          disabled={sweepingAll || scanningId === site.id}
                          aria-label={`Remove ${site.hostname}`}
                          onClick={() => void deleteSite(site.id)}
                          className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-1.5 text-[#991B1B] hover:bg-[#FEE2E2] disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {alertCount > 0 && (
        <section aria-labelledby="quick-remediation-heading" className="rounded-2xl border border-[#CBD5E1] bg-[#0F172A] p-6 text-[#F8FAFC]">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 id="quick-remediation-heading" className="text-base font-bold text-white">
                Instant &lt;head&gt; Fix for Failing Domains ({alertCount})
              </h2>
              <p className="mt-1 text-xs text-[#CBD5E1]">
                Paste above gtm.js / gtag.js in &lt;head&gt; so EEA/UK conversion modeling passes on every cold page load.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const snippet = `<script>\n  window.dataLayer = window.dataLayer || [];\n  function gtag(){dataLayer.push(arguments);}\n  gtag('consent', 'default', {\n    'ad_storage': 'denied',\n    'analytics_storage': 'denied',\n    'ad_user_data': 'denied',\n    'ad_personalization': 'denied',\n    'wait_for_update': 500\n  });\n</script>`;
                void navigator.clipboard?.writeText(snippet).then(() => {
                  setCopiedFix(true);
                  setTimeout(() => setCopiedFix(false), 2000);
                });
              }}
              className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D655E]"
            >
              {copiedFix ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              {copiedFix ? "Fix Snippet Copied" : "Copy Consent v2 Snippet"}
            </button>
          </div>
        </section>
      )}

      {/* Recent Reports & Embed / Audit Ledger */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="recent-reports-heading" className="min-w-0 rounded-2xl border border-[#CBD5E1] bg-white p-6">
          <h2 id="recent-reports-heading" className="text-lg font-bold text-[#0F2942]">
            Recent Audit Reports
          </h2>
          {initialReports.length === 0 ? (
            <p className="mt-3 text-sm text-[#475569]">Run a scan on any monitored domain to generate shareable client reports.</p>
          ) : (
            <ul className="mt-4 divide-y divide-[#E2E8F0]">
              {initialReports.map((rep) => (
                <li key={rep.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{rep.hostname}</p>
                    <p className="text-xs text-[#475569]">
                      Score <strong className="tabular-nums">{rep.score}/100</strong> &bull; {rep.cmpDetected} &bull; {rep.source}
                    </p>
                  </div>
                  <Link
                    href={`/r/${rep.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
                  >
                    View Report
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="disclosure-embed-heading" className="min-w-0 rounded-2xl border border-[#CBD5E1] bg-white p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />
            <h2 id="disclosure-embed-heading" className="text-lg font-bold text-[#0F2942]">
              {workspace.whiteLabel ? "White-Label Disclosure Embed" : "Free-Tier Disclosure Embed"}
            </h2>
          </div>
          <p className="mt-2 text-xs text-[#475569]">
            {workspace.whiteLabel
              ? "Your Agency/Scale plan strips ConsentPulse attribution automatically for client delivery."
              : "Includes ConsentPulse verification backlink on Free/Solo plans. Upgrade to Agency ($69/mo) for white-label embeds."}
          </p>
          <pre
            tabIndex={0}
            aria-label="Disclosure embed HTML snippet"
            className="mt-3 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-xs text-[#334155] focus-visible:outline-2 focus-visible:outline-[#0F766E]"
          >
            <code>{embedCode}</code>
          </pre>

          <h3 className="mt-5 text-sm font-bold text-[#0F2942]">Tamper-Evident Audit Ledger</h3>
          <ul className="mt-2 space-y-1.5 text-xs text-[#475569]">
            {initialLedger.map((entry) => (
              <li key={entry.id} className="truncate font-mono">
                <span className="font-semibold text-[#0F2942]">{entry.eventType}</span> &bull; {entry.eventHash.slice(0, 18)}...
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
