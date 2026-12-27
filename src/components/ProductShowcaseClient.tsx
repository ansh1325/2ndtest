"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Code2, Eye, ShieldAlert, CheckCircle2 } from "lucide-react";

const SLIDES = [
  {
    src: "/showcase/slide-1-16x9.png",
    title: "Slide 1 — Why Tag Assistant Shows Green While Campaigns Lose 40% of EEA Conversions",
    caption: "Clicking Accept in your own browser hides the 500ms cold-visit script-order race condition.",
  },
  {
    src: "/showcase/slide-2-16x9.png",
    title: "Slide 2 — Raw DOM Inspection: Exact Line-by-Line Script Order Proof",
    caption: "ConsentPulse audits initial un-consented HTML before JS runs to verify gtag('consent','default') precedes gtm.js.",
  },
  {
    src: "/showcase/slide-3-16x9.png",
    title: "Slide 3 — All 4 Required Consent Mode v2 Keys + wait_for_update",
    caption: "Detects missing ad_user_data and ad_personalization parameters required for Google Ads Smart Bidding.",
  },
  {
    src: "/showcase/slide-4-16x9.png",
    title: "Slide 4 — Eliminate Cookiebot Subpage Auto-Upgrade Penalties",
    caption: "Replace $43–$120/mo per-domain CMP charges with flat-rate monitoring across 5 to 100 client domains.",
  },
  {
    src: "/showcase/slide-5-16x9.png",
    title: "Slide 5 — 14-Day Free Trial -> Continuous Client Protection",
    caption: "Monitor up to 5 domains free for 14 days with copy-paste fixes and tamper-evident client audit reports.",
  },
];

export function ProductShowcaseClient() {
  const [activeTab, setActiveTab] = useState<"script" | "leaks" | "deck">("script");
  const [slideIdx, setSlideIdx] = useState(0);

  const activeSlide = SLIDES[slideIdx];

  return (
    <section
      aria-labelledby="product-showcase-heading"
      className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-14"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
              See ConsentPulse Catch Real Leaks
            </p>
            <h2 id="product-showcase-heading" className="mt-1.5 text-2xl font-bold text-[#0F2942] sm:text-3xl">
              Visual Pre-Click Diagnostic Proof Before You Spend a Dollar
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">
              Inspect how ConsentPulse catches script race conditions, premature pixel fires, and CMP pricing traps in seconds.
            </p>
          </div>

          <div role="tablist" aria-label="Product walkthrough views" className="flex flex-wrap gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "script"}
              onClick={() => setActiveTab("script")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === "script"
                  ? "bg-[#0F2942] text-white"
                  : "border border-[#CBD5E1] bg-white text-[#0F2942] hover:bg-[#F1F5F9]"
              }`}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              Script-Order Diff
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "leaks"}
              onClick={() => setActiveTab("leaks")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === "leaks"
                  ? "bg-[#0F2942] text-white"
                  : "border border-[#CBD5E1] bg-white text-[#0F2942] hover:bg-[#F1F5F9]"
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              Pixel Leak Visual
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "deck"}
              onClick={() => setActiveTab("deck")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === "deck"
                  ? "bg-[#0F2942] text-white"
                  : "border border-[#CBD5E1] bg-white text-[#0F2942] hover:bg-[#F1F5F9]"
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Product Deck ({SLIDES.length} Slides)
            </button>
          </div>
        </div>

        {activeTab === "script" && (
          <div className="mt-8 grid gap-6 lg:grid-cols-2 lg:items-center">
            <div className="min-w-0 space-y-4">
              <div className="rounded-xl border border-[#FECACA] bg-white p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#991B1B]">
                  Broken Order Caught by ConsentPulse (Score 38/100)
                </p>
                <pre
                  tabIndex={0}
                  aria-label="Broken Consent Mode script order example"
                  className="mt-2.5 overflow-x-auto rounded-lg bg-[#0F172A] p-3.5 font-mono text-xs leading-relaxed text-[#FECACA] focus-visible:outline-2 focus-visible:outline-[#2DD4BF]"
                >
                  <code>{`<!-- ❌ gtm.js fires BEFORE consent default -->
<script src="https://googletagmanager.com/gtm.js?id=GTM-XYZ"></script>
<!-- ❌ Missing ad_user_data & ad_personalization -->
<script>gtag('consent','default',{ad_storage:'denied'});</script>`}</code>
                </pre>
              </div>

              <div className="rounded-xl border border-[#A7F3D0] bg-white p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#065F46]">
                  1-Click ConsentPulse &lt;head&gt; Fix (Score 100/100)
                </p>
                <pre
                  tabIndex={0}
                  aria-label="Verified Consent Mode v2 script order remediation snippet"
                  className="mt-2.5 overflow-x-auto rounded-lg bg-[#0F172A] p-3.5 font-mono text-xs leading-relaxed text-[#A7F3D0] focus-visible:outline-2 focus-visible:outline-[#2DD4BF]"
                >
                  <code>{`<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('consent', 'default', {
    ad_storage: 'denied', analytics_storage: 'denied',
    ad_user_data: 'denied', ad_personalization: 'denied',
    wait_for_update: 500
  });
</script>
<script src="https://googletagmanager.com/gtm.js?id=GTM-XYZ"></script>`}</code>
                </pre>
              </div>
            </div>

            <div className="min-w-0 overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/showcase/banner-script-order-proof-16x9.jpg"
                alt="ConsentPulse visual diagram comparing broken Google Tag Manager load order versus verified Consent Mode v2 order"
                className="h-auto w-full object-cover"
              />
              <div className="border-t border-[#E2E8F0] p-4">
                <p className="text-sm font-bold text-[#0F2942]">Instant Root-Cause Pinpointing</p>
                <p className="mt-1 text-xs text-[#475569]">
                  Paste any client URL above to inspect live DOM execution order, cookie attributes, and exact fix snippets in under 5 seconds.
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTab === "leaks" && (
          <div className="mt-8 grid gap-6 lg:grid-cols-2 lg:items-center">
            <div className="min-w-0 rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
                Example Live Interception
              </p>
              <h3 className="mt-1 text-lg font-bold text-[#0F2942]">
                Cold-Visit First 500ms Timeline
              </h3>
              <ul className="mt-4 space-y-3 text-sm">
                <li className="flex items-start gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#991B1B]" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#991B1B]">01. Meta Pixel &amp; _fbp fired before click</p>
                    <p className="text-xs text-[#7F1D1D]">
                      <code>connect.facebook.net/en_US/fbevents.js</code> embedded directly outside CMP gate.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#92400E]" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#92400E]">02. Missing /.well-known/gpc.json endpoint</p>
                    <p className="text-xs text-[#78350F]">
                      Global Privacy Control HTTP signal lacks verifiable <code>{`{"gpc": true}`}</code> disclosure.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#065F46]" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#065F46]">03. Verified Remediation + Audit Ledger</p>
                    <p className="text-xs text-[#065F46]">
                      ConsentPulse exports client-ready PDF proof and monitors daily so plugin updates never break tags again.
                    </p>
                  </div>
                </li>
              </ul>
            </div>

            <div className="min-w-0 overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/showcase/banner-cost-comparison-16x9.jpg"
                alt="Visual agency cost comparison showing $1,075/month Cookiebot bill versus $69/month ConsentPulse flat pricing"
                className="h-auto w-full object-cover"
              />
              <div className="border-t border-[#E2E8F0] p-4">
                <p className="text-sm font-bold text-[#0F2942]">Built for Agencies Tired of Subpage Surcharges</p>
                <p className="mt-1 text-xs text-[#475569]">
                  Zero surprise invoices when client blogs, WooCommerce filters, or Shopify collections cross arbitrary URL caps.
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTab === "deck" && (
          <div className="mt-8 rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-sm sm:p-6">
            <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#0F172A]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeSlide.src}
                alt={activeSlide.title}
                className="h-auto w-full object-contain"
              />
            </div>
            <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-bold text-[#0F2942]">{activeSlide.title}</p>
                <p className="mt-0.5 text-xs text-[#475569]">{activeSlide.caption}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous product slide"
                  onClick={() => setSlideIdx((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2942] hover:bg-[#F1F5F9]"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Prev
                </button>
                <span className="tabular-nums text-xs font-semibold text-[#475569]">
                  {slideIdx + 1} / {SLIDES.length}
                </span>
                <button
                  type="button"
                  aria-label="Next product slide"
                  onClick={() => setSlideIdx((prev) => (prev + 1) % SLIDES.length)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#173B5E]"
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
