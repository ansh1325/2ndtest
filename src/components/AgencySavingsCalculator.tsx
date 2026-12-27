"use client";

import Link from "next/link";
import { useState } from "react";

export function AgencySavingsCalculator() {
  const [domains, setDomains] = useState(25);
  const [highUrlTier, setHighUrlTier] = useState(true);

  const cookiebotPerDomain = highUrlTier ? 43 : 15;
  const cookiebotMonthly = domains * cookiebotPerDomain;

  const recommendedPlan =
    domains <= 5
      ? { name: "Solo Growth", price: 29 }
      : domains <= 25
        ? { name: "Agency Guard", price: 69 }
        : { name: "Agency Scale", price: 149 };

  const monthlySavings = Math.max(0, cookiebotMonthly - recommendedPlan.price);
  const annualSavings = monthlySavings * 12;

  return (
    <section
      aria-labelledby="roi-calculator-heading"
      className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
            Interactive Cost &amp; Margin Calculator
          </p>
          <h2 id="roi-calculator-heading" className="mt-1 text-xl font-bold text-[#0F2942] sm:text-2xl">
            How Much Does Per-Subpage CMP Billing Cost Your Team?
          </h2>
        </div>
        <div className="inline-flex rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-1">
          <button
            type="button"
            onClick={() => setHighUrlTier(false)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              !highUrlTier ? "bg-[#0F2942] text-white" : "text-[#475569] hover:text-[#0F2942]"
            }`}
          >
            &lt; 500 subpages ($15/site)
          </button>
          <button
            type="button"
            onClick={() => setHighUrlTier(true)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              highUrlTier ? "bg-[#0F2942] text-white" : "text-[#475569] hover:text-[#0F2942]"
            }`}
          >
            Blogs / Shopify &gt;3,500 URLs ($43/site)
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:items-center">
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="agency-domain-slider" className="text-sm font-bold text-[#0F2942]">
              Client Domains Managed
            </label>
            <span className="tabular-nums rounded-md bg-[#F0FDFA] px-3 py-1 text-sm font-extrabold text-[#0F766E]">
              {domains} {domains === 1 ? "domain" : "domains"}
            </span>
          </div>
          <input
            id="agency-domain-slider"
            type="range"
            min={1}
            max={100}
            value={domains}
            onChange={(e) => setDomains(Number(e.target.value))}
            className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#E2E8F0] accent-[#0F766E]"
          />
          <div className="mt-2 flex justify-between text-xs text-[#475569] tabular-nums">
            <span>1 domain</span>
            <span>25 domains</span>
            <span>50 domains</span>
            <span>100 domains</span>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-[#475569]">
            Even on our <strong className="text-[#0F172A]">{recommendedPlan.name}</strong> tier, every domain covers unlimited subpages, daily drift monitoring, and a 14-day free trial before you ever pay a cent.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4">
            <p className="text-xs font-semibold text-[#991B1B]">Cookiebot Bill</p>
            <p className="mt-1 tabular-nums text-2xl font-extrabold text-[#991B1B]">
              ${cookiebotMonthly.toLocaleString()}
              <span className="text-xs font-medium">/mo</span>
            </p>
          </div>
          <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-4">
            <p className="text-xs font-semibold text-[#065F46]">ConsentPulse ({recommendedPlan.name})</p>
            <p className="mt-1 tabular-nums text-2xl font-extrabold text-[#065F46]">
              ${recommendedPlan.price}
              <span className="text-xs font-medium">/mo</span>
            </p>
          </div>
          <div className="rounded-xl border border-[#0F2942] bg-[#0F2942] p-4 text-white">
            <p className="text-xs font-semibold text-[#CBD5E1]">Annual Savings</p>
            <p className="mt-1 tabular-nums text-2xl font-extrabold">
              ${annualSavings.toLocaleString()}
            </p>
            <p className="mt-0.5 tabular-nums text-[11px] text-[#99F6E4]">
              (${monthlySavings.toLocaleString()}/mo saved)
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] pt-5">
        <p className="text-xs font-medium text-[#475569]">
          Start with <strong className="text-[#0F2942]">14 days free</strong> (up to 5 domains, zero credit card required) &bull; Cancel anytime
        </p>
        <Link
          href="/signup"
          className="rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D655E]"
        >
          Start 14-Day Free Trial
        </Link>
      </div>
    </section>
  );
}
