"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, ExternalLink, Search, ShieldAlert } from "lucide-react";
import type { ConsentAuditResult } from "@/lib/scanner";

interface ScannerResponse {
  reportSlug: string;
  reportId: string;
  audit: ConsentAuditResult;
}

interface ScannerClientProps {
  initialUrl?: string;
  autoRun?: boolean;
}

export function ScannerClient({ initialUrl = "", autoRun = false }: ScannerClientProps) {
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScannerResponse | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const autoRanRef = useRef(false);

  const executeScan = useCallback(async (target: string) => {
    const trimmed = target.trim();
    if (!trimmed) {
      setError("Enter a domain or page URL to scan (e.g. https://example.com).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = (await response.json()) as ScannerResponse & { error?: string };
      if (!response.ok) {
        setError(data.error || "Unable to complete scan.");
        setResult(null);
      } else {
        setResult(data);
      }
    } catch {
      setError("Network error while executing live audit. Please retry.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (autoRun && initialUrl && !autoRanRef.current) {
      autoRanRef.current = true;
      void executeScan(initialUrl);
    }
  }, [autoRun, executeScan, initialUrl]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void executeScan(urlInput);
  };

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // clipboard blocked in headless mode
    }
  };

  const badgeHtml = result
    ? `<aside aria-label="Privacy and Consent Disclosure" style="font-family:system-ui,sans-serif;font-size:12px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;display:inline-flex;gap:8px;align-items:center;background:#ffffff;color:#0f172a;">
  <strong>Consent Mode v2 Score: ${result.audit.score}/100</strong>
  <span>&bull;</span>
  <a href="https://consentpulse.app/?url=${encodeURIComponent(result.audit.hostname)}" rel="noopener" style="color:#0f766e;font-weight:600;text-decoration:underline;">Consent Signals Verified by ConsentPulse</a>
</aside>`
    : "";

  return (
    <section id="scanner" aria-labelledby="scanner-heading" className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="scanner-heading" className="text-xl font-bold text-[#0F2942]">
            Instant Consent Mode v2 &amp; Tracker Leak Audit
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            No signup required. Inspects live HTML script ordering, all 4 Google v2 keys, CMP vendor, pre-consent pixels, cookies &amp; GPC.
          </p>
        </div>
        <span className="inline-flex w-fit items-center rounded-full border border-[#CCFBF1] bg-[#F0FDFA] px-3 py-1 text-xs font-semibold text-[#0F766E]">
          Results in &lt;5 seconds
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <label htmlFor="scanner-url-input" className="sr-only">
            Website URL to audit
          </label>
          <input
            id="scanner-url-input"
            name="url"
            type="text"
            inputMode="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://yourclientdomain.com"
            className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E] focus:bg-white focus:outline-2 focus:outline-[#0F766E]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F2942] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#173B5E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          {loading ? "Auditing Live..." : "Run Live Audit"}
        </button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#475569]">
        <span>Quick test:</span>
        {["https://example.com", "https://wordpress.org", "https://shopify.com"].map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => {
              setUrlInput(sample);
              void executeScan(sample);
            }}
            className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 font-medium text-[#0F2942] hover:bg-[#F1F5F9] focus-visible:outline-2 focus-visible:outline-[#0F766E]"
          >
            {sample.replace("https://", "")}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="mt-5 flex items-start gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Audit blocked or unreachable</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {result && (
        <div className="mt-7 space-y-6 border-t border-[#E2E8F0] pt-6">
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                Live Audit Report &bull; {result.audit.hostname}
              </p>
              <div className="mt-1 flex items-center gap-3">
                <span className="tabular-nums text-3xl font-extrabold text-[#0F2942]">
                  {result.audit.score}/100
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                    result.audit.verdict === "pass"
                      ? "bg-[#ECFDF5] text-[#065F46]"
                      : result.audit.verdict === "warn"
                        ? "bg-[#FFFBEB] text-[#92400E]"
                        : "bg-[#FEF2F2] text-[#991B1B]"
                  }`}
                >
                  {result.audit.verdict === "pass"
                    ? "Signal Ready"
                    : result.audit.verdict === "warn"
                      ? "Signal Drift Risk"
                      : "Critical Revenue / Compliance Leak"}
                </span>
              </div>
              <p className="mt-2 text-xs text-[#475569]">
                CMP Detected: <strong className="text-[#0F172A]">{result.audit.cmpDetected}</strong> &bull;
                Pre-consent trackers: <strong className="text-[#0F172A]">{result.audit.preConsentTrackers.length}</strong> &bull;
                GPC file: <strong className="text-[#0F172A]">{result.audit.gpcSupported ? "Present" : "Missing"}</strong>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/r/${result.reportSlug}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0F2942] hover:bg-[#F1F5F9]"
              >
                Shareable Report
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href={`/signup?url=${encodeURIComponent(result.audit.targetUrl)}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D655E]"
              >
                Start 14-Day Free Trial
              </Link>
            </div>
          </div>

          {/* 4 Required Consent Mode v2 Parameter Chips */}
          <div>
            <h3 className="text-sm font-bold text-[#0F2942]">Google Consent Mode v2 Parameter Matrix</h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {[
                { label: "ad_storage", ok: result.audit.hasAdStorage },
                { label: "analytics_storage", ok: result.audit.hasAnalyticsStorage },
                { label: "ad_user_data", ok: result.audit.hasAdUserData },
                { label: "ad_personalization", ok: result.audit.hasAdPersonalization },
                { label: "Script Order < GTM", ok: result.audit.consentOrderValid },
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
                  <p className="mt-1 text-xs font-bold">{item.ok ? "Verified" : "Missing / Broken"}</p>
                </div>
              ))}
            </div>
          </div>

          {/* DOM Execution Sequence Trace */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2942]">
              Observed HTML &lt;script&gt; Execution Sequence
            </h3>
            {result.audit.scriptTrace && result.audit.scriptTrace.length > 0 ? (
              <ol className="mt-2.5 flex flex-wrap gap-2">
                {result.audit.scriptTrace.map((step) => (
                  <li
                    key={`${step.order}-${step.label}`}
                    className={`rounded-md border px-3 py-1.5 font-mono text-xs font-semibold ${
                      step.status === "pass"
                        ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                        : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                    }`}
                  >
                    #{step.order} {step.label}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-xs text-[#475569]">
                0 Consent Mode or tracking &lt;script&gt; executions detected in raw initial HTML.
              </p>
            )}
          </div>

          {/* Detailed Findings */}
          <div>
            <h3 className="text-sm font-bold text-[#0F2942]">Diagnostic Breakdown</h3>
            <ul className="mt-2.5 space-y-2.5">
              {result.audit.findings.map((finding) => (
                <li
                  key={finding.id}
                  className="rounded-lg border border-[#E2E8F0] bg-white p-4"
                >
                  <div className="flex items-start gap-3">
                    {finding.severity === "pass" ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#047857]" aria-hidden="true" />
                    ) : finding.severity === "warn" ? (
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" aria-hidden="true" />
                    ) : (
                      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#0F172A]">{finding.title}</p>
                      <p className="mt-1 text-sm text-[#475569]">{finding.detail}</p>
                      <p className="mt-1.5 text-xs font-medium text-[#0F766E]">
                        Fix: {finding.remediation}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Copy-paste remediation + Viral Free-Tier Embed Widget */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-[#0F172A] p-4 text-[#F8FAFC]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#CBD5E1]">
                  1-Click &lt;head&gt; Consent Mode v2 Fix
                </p>
                <button
                  type="button"
                  onClick={() => void copyText(result.audit.remediationSnippet, "fix")}
                  className="inline-flex items-center gap-1 rounded bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  {copiedId === "fix" ? "Copied!" : "Copy Fix"}
                </button>
              </div>
              <pre
                tabIndex={0}
                aria-label="Consent Mode v2 head script remediation snippet"
                className="mt-3 overflow-x-auto font-mono text-xs leading-relaxed text-[#E2E8F0] focus-visible:outline-2 focus-visible:outline-[#2DD4BF]"
              >
                <code>{result.audit.remediationSnippet}</code>
              </pre>
            </div>

            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                  Free Privacy Disclosure Embed (White-Label on Paid)
                </p>
                <button
                  type="button"
                  onClick={() => void copyText(badgeHtml, "badge")}
                  className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0F2942] hover:bg-[#F1F5F9]"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  {copiedId === "badge" ? "Copied!" : "Copy Embed"}
                </button>
              </div>
              <pre
                tabIndex={0}
                aria-label="Privacy disclosure embed snippet"
                className="mt-3 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white p-3 font-mono text-xs text-[#334155] focus-visible:outline-2 focus-visible:outline-[#0F766E]"
              >
                <code>{badgeHtml}</code>
              </pre>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
