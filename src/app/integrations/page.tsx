import type { Metadata } from "next";
import Link from "next/link";
import { Code2, PlugZap, ShieldCheck } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Optional Integrations — WordPress Guard & GitHub CI Connector",
  description:
    "Optional additive lead-magnet connectors feeding verified consent audits into your ConsentPulse SaaS workspace: WordPress Consent Mode v2 Guard and GitHub Actions PR gate.",
};

export default function IntegrationsPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 shadow-sm">
          <p className="inline-flex items-center gap-2 rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-3 py-1 text-xs font-semibold text-[#0F2942]">
            <PlugZap className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
            Optional Additive Connectors
          </p>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0F2942] sm:text-4xl">
            WordPress &amp; CI Integrations for ConsentPulse
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-relaxed text-[#475569]">
            ConsentPulse works out of the box from your browser on any URL without installing code. For teams that want
            automated <code className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-sm text-[#0F172A]">&lt;head&gt;</code>{" "}
            pinning or deploy-time PR checks, these optional free connectors feed audits and signups directly into your
            ConsentPulse monitoring workspace.
          </p>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <section className="min-w-0 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-6">
              <div className="flex items-center gap-2 text-[#0F2942]">
                <ShieldCheck className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />
                <h2 className="text-xl font-bold">ConsentPulse WP Guard (WordPress Connector)</h2>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                Lightweight WordPress connector located at{" "}
                <code className="rounded bg-white px-1.5 py-0.5 text-xs text-[#0F172A]">
                  trojan-horse/consentpulse-wp-guard/
                </code>{" "}
                that outputs <code className="text-xs">gtag(&apos;consent&apos;, &apos;default&apos;)</code> at{" "}
                <code className="text-xs">wp_head</code> priority <code className="text-xs">-999</code>, serves{" "}
                <code className="text-xs">/.well-known/gpc.json</code>, and includes a one-click &ldquo;Run Free Live
                Audit&rdquo; CTA into ConsentPulse.
              </p>
              <pre
                tabIndex={0}
                aria-label="WordPress Consent Mode v2 head snippet"
                className="mt-4 overflow-x-auto rounded-lg bg-[#0F172A] p-4 font-mono text-xs text-[#F8FAFC]"
              >
{`// Pinned before theme & tag plugins (wp_head priority -999)
gtag('consent', 'default', {
  'ad_storage': 'denied',
  'analytics_storage': 'denied',
  'ad_user_data': 'denied',
  'ad_personalization': 'denied',
  'wait_for_update': 500
});`}
              </pre>
            </section>

            <section className="min-w-0 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-6">
              <div className="flex items-center gap-2 text-[#0F2942]">
                <Code2 className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />
                <h2 className="text-xl font-bold">GitHub Actions PR Gate (`/api/ci/audit`)</h2>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                Optional CI workflow template located at{" "}
                <code className="rounded bg-white px-1.5 py-0.5 text-xs text-[#0F172A]">
                  trojan-horse/github-action/consentpulse-ci.yml
                </code>{" "}
                that posts rendered HTML builds to <code className="text-xs">/api/ci/audit</code> and fails pull requests
                if Consent Mode v2 score drops below 80.
              </p>
              <pre
                tabIndex={0}
                aria-label="GitHub Actions CI curl audit command"
                className="mt-4 overflow-x-auto rounded-lg bg-[#0F172A] p-4 font-mono text-xs text-[#F8FAFC]"
              >
{`curl -sfS -X POST "$CONSENTPULSE_URL/api/ci/audit" \\
  -H "Authorization: Bearer $CI_INGEST_SECRET" \\
  -H "Content-Type: application/json" \\
  -d @payload.json`}
              </pre>
            </section>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#CBD5E1] bg-[#ECFDF5] p-6">
            <div>
              <h2 className="text-lg font-bold text-[#065F46]">Start With a Live Domain Scan First</h2>
              <p className="mt-1 text-sm text-[#065F46]">
                Run an unauthenticated 10-second check on any client URL before deploying connectors.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/#scanner"
                className="rounded-lg bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173B5E]"
              >
                Run Free Live Audit
              </Link>
              <Link
                href="/pricing"
                className="rounded-lg border border-[#0F766E] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F766E] hover:bg-[#F0FDFA]"
              >
                Agency Pricing ($69/mo)
              </Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
