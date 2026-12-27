import Link from "next/link";
import { ArrowRight, CheckCircle2, Lock, RefreshCw, ShieldCheck } from "lucide-react";
import { AgencySavingsCalculator } from "@/components/AgencySavingsCalculator";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { ProductShowcaseClient } from "@/components/ProductShowcaseClient";
import { ScannerClient } from "@/components/ScannerClient";
import { getSessionContext } from "@/lib/auth";
import { PLANS } from "@/lib/plans";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ url?: string }>;
}) {
  const params = await searchParams;
  const initialUrl = typeof params.url === "string" ? params.url.trim().slice(0, 2048) : "";
  const session = await getSessionContext();
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://consentpulse.app").replace(/\/$/, "");
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "ConsentPulse",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: appUrl,
    description:
      "Flat-rate multi-domain Google Consent Mode v2 script-order verification, pre-consent pixel leak detection, and GPC compliance monitor.",
    offers: {
      "@type": "AggregateOffer",
      lowPrice: "0",
      highPrice: "149",
      priceCurrency: "USD",
    },
  }).replace(/</g, "\\u003c");

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar authenticated={Boolean(session)} workspaceName={session?.workspaceName} />

      <main id="main-content" className="flex-1">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
        {/* Hero */}
        <section className="border-b border-[#E2E8F0] bg-white">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#0F2942]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                June 2026 Google Consent Mode v2 Enforcement Ready
              </span>
              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0F2942] sm:text-5xl">
                Stop Losing Google Ads Conversions &amp; Overpaying Cookiebot Per Subpage.
              </h1>
              <p className="mt-4 text-lg leading-relaxed text-[#475569]">
                In under 10 seconds, audit whether <code className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-sm text-[#0F2942]">gtag(&apos;consent&apos;,&apos;default&apos;)</code> fires{" "}
                <strong className="text-[#0F172A]">before</strong> GTM, verify all 4 Consent Mode v2 parameters, catch pre-consent Meta/GA4 pixel leaks, and monitor up to 100 client domains at one flat monthly price.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-4 text-sm text-[#334155]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#047857]" aria-hidden="true" />
                  14-day free trial (5 domains, no card)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#047857]" aria-hidden="true" />
                  Zero per-subpage auto-upgrades
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#047857]" aria-hidden="true" />
                  30-day conversion-recovery guarantee
                </span>
              </div>
            </div>

            <div className="mt-10">
              <ScannerClient initialUrl={initialUrl} autoRun={Boolean(initialUrl)} />
            </div>
          </div>
        </section>

        {/* Interactive Visual Walkthrough & Real Product Proof */}
        <ProductShowcaseClient />

        {/* Value Proof & Incumbent Cost Comparison */}
        <section aria-labelledby="cost-trap-heading" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <AgencySavingsCalculator />
          <div className="mt-12 grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <h2 id="cost-trap-heading" className="text-2xl font-bold text-[#0F2942] sm:text-3xl">
                Why Agencies Replace Cookiebot &amp; OneTrust With ConsentPulse
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#475569]">
                Cookiebot crawls your client sites monthly and automatically bumps accounts from $10 to $43–$120/mo per domain whenever blog tags or Shopify pagination cross arbitrary subpage thresholds. ConsentPulse charges one flat agency rate with continuous drift checks and instant code remediation.
              </p>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <RefreshCw className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />
                  <h3 className="mt-2 text-sm font-bold text-[#0F2942]">Script-Order Guard</h3>
                  <p className="mt-1 text-sm text-[#475569]">
                    Detects when <code className="font-mono text-xs">gtm.js</code> executes ahead of <code className="font-mono text-xs">consent default</code>, preventing silent Smart Bidding drops.
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <Lock className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />
                  <h3 className="mt-2 text-sm font-bold text-[#0F2942]">Tamper-Evident Ledger</h3>
                  <p className="mt-1 text-sm text-[#475569]">
                    Every automated audit generates a SHA-256 hash-chained compliance log ready for client &amp; regulator proof.
                  </p>
                </div>
              </div>
            </div>

            <div className="min-w-0 overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-sm">
              <div className="border-b border-[#E2E8F0] bg-[#0F2942] px-5 py-3.5 text-white">
                <p className="text-sm font-bold">25-Client Agency Cost Comparison (Monthly)</p>
              </div>
              <div tabIndex={0} aria-label="Agency monthly cost comparison table" className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-[#0F766E]">
                <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAFC] text-xs uppercase text-[#475569]">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Platform</th>
                    <th className="px-5 py-3 font-semibold">Billing Model</th>
                    <th className="px-5 py-3 font-semibold">25 Client Domains</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  <tr>
                    <td className="px-5 py-3.5 font-semibold text-[#0F172A]">Cookiebot Medium</td>
                    <td className="px-5 py-3.5 text-[#475569]">Per domain + subpages</td>
                    <td className="px-5 py-3.5 font-bold text-[#991B1B] tabular-nums">$1,075 / mo</td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3.5 font-semibold text-[#0F172A]">OneTrust Enterprise</td>
                    <td className="px-5 py-3.5 text-[#475569]">Annual contract</td>
                    <td className="px-5 py-3.5 font-bold text-[#991B1B] tabular-nums">$850+ / mo</td>
                  </tr>
                  <tr className="bg-[#F0FDFA]">
                    <td className="px-5 py-3.5 font-bold text-[#0F2942]">ConsentPulse Agency</td>
                    <td className="px-5 py-3.5 font-medium text-[#0F766E]">Flat rate, unlimited subpages</td>
                    <td className="px-5 py-3.5 font-extrabold text-[#065F46] tabular-nums">$69 / mo</td>
                  </tr>
                </tbody>
              </table>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Preview */}
        <section aria-labelledby="pricing-preview-heading" className="border-t border-[#E2E8F0] bg-white py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 id="pricing-preview-heading" className="text-2xl font-bold text-[#0F2942]">
                  Simple, Flat-Rate Multi-Domain Pricing
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  Start with a 14-day free trial (5 domains, zero credit card). Unlimited subpages on every paid plan.
                </p>
              </div>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] hover:underline"
              >
                Compare all plans
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {Object.values(PLANS).map((plan) => (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-xl border p-5 ${
                    plan.id === "agency"
                      ? "border-[#0F2942] bg-[#F8FAFC] ring-1 ring-[#0F2942]"
                      : "border-[#E2E8F0] bg-white"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-[#0F2942]">{plan.name}</h3>
                      {plan.id === "agency" && (
                        <span className="rounded-full bg-[#0F2942] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          Best ROI
                        </span>
                      )}
                    </div>
                    <p className="mt-2 tabular-nums">
                      <span className="text-3xl font-extrabold text-[#0F172A]">${plan.monthlyPriceUsd}</span>
                      <span className="text-sm text-[#475569]">{plan.priceSuffix}</span>
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-[#475569]">{plan.tagline}</p>
                    <ul className="mt-4 space-y-2 text-xs text-[#334155]">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    href={plan.id === "free" ? "/signup" : `/pricing?plan=${plan.id}`}
                    className={`mt-6 block rounded-lg px-4 py-2.5 text-center text-xs font-semibold ${
                      plan.id === "agency"
                        ? "bg-[#0F2942] text-white hover:bg-[#173B5E]"
                        : "border border-[#CBD5E1] bg-white text-[#0F2942] hover:bg-[#F1F5F9]"
                    }`}
                  >
                    {plan.id === "free" ? "Start 14-Day Free Trial" : `Choose ${plan.name}`}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
