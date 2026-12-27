"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { PLANS, type PlanId } from "@/lib/plans";

interface PricingClientProps {
  authenticated: boolean;
  currentPlan: string;
  subscriptionStatus?: string;
  trialDaysRemaining?: number;
}

export function PricingClient({
  authenticated,
  currentPlan,
  subscriptionStatus = "trialing",
  trialDaysRemaining = 14,
}: PricingClientProps) {
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const startCheckout = async (plan: Exclude<PlanId, "free">) => {
    setLoadingPlan(plan);
    setMessage(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok) {
        setMessage(data.error || "Unable to open checkout session.");
        return;
      }
      if (data.url) {
        window.location.assign(data.url);
      }
    } catch {
      setMessage("Network error while preparing checkout.");
    } finally {
      setLoadingPlan(null);
    }
  };

  return (
    <div>
      {message && (
        <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm text-[#92400E]">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>{message}</p>
        </div>
      )}

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {Object.values(PLANS).map((plan) => {
          const isCurrent = authenticated && currentPlan === plan.id;
          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between rounded-2xl border p-6 ${
                plan.id === "agency"
                  ? "border-[#0F2942] bg-white ring-2 ring-[#0F2942]"
                  : "border-[#E2E8F0] bg-white"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-[#0F2942]">{plan.name}</h2>
                  {plan.id === "agency" && (
                    <span className="rounded-full bg-[#0F2942] px-2.5 py-0.5 text-xs font-semibold text-white">
                      Most Popular
                    </span>
                  )}
                </div>
                <p className="mt-3 tabular-nums">
                  <span className="text-4xl font-extrabold text-[#0F172A]">${plan.monthlyPriceUsd}</span>
                  <span className="text-sm text-[#475569]">{plan.priceSuffix}</span>
                </p>
                <p className="mt-2 text-xs font-semibold text-[#0F766E]">{plan.scanCadence}</p>
                <p className="mt-2 text-sm text-[#475569]">{plan.tagline}</p>

                <ul className="mt-5 space-y-2.5 text-sm text-[#334155]">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7">
                {plan.id === "free" ? (
                  <Link
                    href={authenticated ? "/dashboard" : "/signup"}
                    className="block w-full rounded-lg border border-[#CBD5E1] bg-white px-4 py-2.5 text-center text-sm font-semibold text-[#0F2942] hover:bg-[#F1F5F9]"
                  >
                    {authenticated
                      ? subscriptionStatus === "trialing"
                        ? `Trial Active (${trialDaysRemaining}d Left)`
                        : "Open Workspace"
                      : "Start 14-Day Free Trial"}
                  </Link>
                ) : !authenticated ? (
                  <Link
                    href="/signup"
                    className={`block w-full rounded-lg px-4 py-2.5 text-center text-sm font-semibold ${
                      plan.id === "agency"
                        ? "bg-[#0F2942] text-white hover:bg-[#173B5E]"
                        : "bg-[#0F766E] text-white hover:bg-[#0D655E]"
                    }`}
                  >
                    Start 14-Day Free Trial First
                  </Link>
                ) : isCurrent && subscriptionStatus === "active" ? (
                  <span className="block w-full rounded-lg bg-[#ECFDF5] px-4 py-2.5 text-center text-sm font-semibold text-[#065F46]">
                    Active Paid Plan
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={loadingPlan === plan.id}
                    onClick={() => void startCheckout(plan.id as Exclude<PlanId, "free">)}
                    className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${
                      plan.id === "agency"
                        ? "bg-[#0F2942] hover:bg-[#173B5E]"
                        : "bg-[#0F766E] hover:bg-[#0D655E]"
                    }`}
                  >
                    {loadingPlan === plan.id
                      ? "Opening checkout..."
                      : subscriptionStatus === "expired" || subscriptionStatus === "canceled"
                        ? `Pay & Activate ${plan.name}`
                        : `Upgrade to ${plan.name}`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
