import type { Metadata } from "next";
import { AgencySavingsCalculator } from "@/components/AgencySavingsCalculator";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { PricingClient } from "@/components/PricingClient";
import { getSessionContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Flat-Rate Agency & Business Pricing",
  description:
    "Unlimited subpages on every plan. Replace Cookiebot's $43-$120/domain/mo fees with flat-rate multi-domain Consent Mode v2 monitoring.",
};

export default async function PricingPage() {
  const session = await getSessionContext();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar authenticated={Boolean(session)} workspaceName={session?.workspaceName} />
      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#0F2942] sm:text-4xl">
            14-Day Free Trial. Zero Subpage Auto-Upgrades.
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[#475569]">
            Monitor up to 5 domains free for 14 days with zero credit card required. Then activate Solo, Agency, or Scale to keep continuous monitoring, automated drift alerts, and our 30-day conversion-recovery guarantee.
          </p>
        </div>

        <div className="mt-10">
          <PricingClient
            authenticated={Boolean(session)}
            currentPlan={session?.plan ?? "free"}
            subscriptionStatus={session?.subscriptionStatus ?? "trialing"}
            trialDaysRemaining={session?.trialDaysRemaining ?? 14}
          />
        </div>

        <div className="mt-12">
          <AgencySavingsCalculator />
        </div>
      </main>
      <Footer />
    </div>
  );
}
