export const TRIAL_DAYS = 14;
export const TRIAL_MAX_SITES = 5;

export type PlanId = "free" | "solo" | "agency" | "scale";
export type WorkspaceSubscriptionState = "trialing" | "active" | "expired" | "canceled";

export interface WorkspaceEntitlement {
  active: boolean;
  state: WorkspaceSubscriptionState;
  daysRemaining: number;
  requiresPayment: boolean;
}

export interface PlanDefinition {
  id: PlanId;
  name: string;
  monthlyPriceUsd: number;
  priceSuffix: string;
  maxSites: number;
  whiteLabel: boolean;
  scanCadence: string;
  tagline: string;
  features: string[];
  stripeEnvKey?: string;
  creemEnvKey?: string;
  dodoEnvKey?: string;
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    name: "14-Day Free Trial",
    monthlyPriceUsd: 0,
    priceSuffix: "/14 days",
    maxSites: TRIAL_MAX_SITES,
    whiteLabel: false,
    scanCadence: "Daily drift checks for 14 days",
    tagline: "Full 14-day trial for up to 5 domains — no card required, then pay to keep monitoring",
    features: [
      "Up to 5 monitored domains for 14 full days ($0 today)",
      "Consent Mode v2 script-order & 4-parameter audit",
      "Pre-consent tracker, pixel & cookie leak alerts",
      "Pay $29–$149/mo after Day 14 to keep continuous checks",
    ],
  },
  solo: {
    id: "solo",
    name: "Solo Growth",
    monthlyPriceUsd: 29,
    priceSuffix: "/month",
    maxSites: 5,
    whiteLabel: false,
    scanCadence: "Daily automated drift checks",
    tagline: "Protect Google Ads conversions & replace Cookiebot subpage fees",
    stripeEnvKey: "STRIPE_PRICE_SOLO",
    creemEnvKey: "CREEM_PRODUCT_SOLO",
    dodoEnvKey: "DODO_PRODUCT_SOLO",
    features: [
      "Up to 5 domains — zero subpage fees or auto-upgrades",
      "Daily automated Consent Mode v2 & GTM drift monitor",
      "One-click gtag('consent','default') & WordPress fixes",
      "Tamper-evident audit ledger & shareable client reports",
    ],
  },
  agency: {
    id: "agency",
    name: "Agency Guard",
    monthlyPriceUsd: 69,
    priceSuffix: "/month",
    maxSites: 25,
    whiteLabel: true,
    scanCadence: "Daily + CI PR checks",
    tagline: "Flat-rate monitoring for PPC, WordPress & Shopify agencies",
    stripeEnvKey: "STRIPE_PRICE_AGENCY",
    creemEnvKey: "CREEM_PRODUCT_AGENCY",
    dodoEnvKey: "DODO_PRODUCT_AGENCY",
    features: [
      "Up to 25 client domains (replaces $1,075+/mo in Cookiebot fees)",
      "White-label client audit reports & unbranded disclosure embeds",
      "CI/CD & GitHub Action audit ingest webhook",
      "Priority drift alerts & 14-day risk-free start",
    ],
  },
  scale: {
    id: "scale",
    name: "Agency Scale",
    monthlyPriceUsd: 149,
    priceSuffix: "/month",
    maxSites: 100,
    whiteLabel: true,
    scanCadence: "Continuous + API & CI",
    tagline: "High-volume protection for multi-brand teams & consultancies",
    stripeEnvKey: "STRIPE_PRICE_SCALE",
    creemEnvKey: "CREEM_PRODUCT_SCALE",
    dodoEnvKey: "DODO_PRODUCT_SCALE",
    features: [
      "Up to 100 client domains with unlimited subpage depth",
      "Full white-label reports, embeds & custom audit ledger export",
      "Automated CI/CD deployment gates & bulk verification",
      "Dedicated onboarding & SLA monitoring",
    ],
  },
};

export function getPlanDefinition(plan: string): PlanDefinition {
  if (plan === "solo" || plan === "agency" || plan === "scale" || plan === "free") {
    return PLANS[plan];
  }
  return PLANS.free;
}

export function resolveWorkspaceEntitlement(input: {
  plan: string;
  subscriptionStatus?: string | null;
  trialEndsAt?: Date | string | null;
  now?: Date;
}): WorkspaceEntitlement {
  const status = (input.subscriptionStatus ?? "trialing").trim().toLowerCase();
  const isPaidPlan = input.plan === "solo" || input.plan === "agency" || input.plan === "scale";

  if (status === "active" && isPaidPlan) {
    return {
      active: true,
      state: "active",
      daysRemaining: 0,
      requiresPayment: false,
    };
  }

  if (status === "canceled") {
    return {
      active: false,
      state: "canceled",
      daysRemaining: 0,
      requiresPayment: true,
    };
  }

  if (status === "expired") {
    return {
      active: false,
      state: "expired",
      daysRemaining: 0,
      requiresPayment: true,
    };
  }

  if (input.trialEndsAt) {
    const endMs = new Date(input.trialEndsAt).getTime();
    const nowMs = (input.now ?? new Date()).getTime();
    if (Number.isFinite(endMs) && endMs > nowMs) {
      const daysRemaining = Math.max(1, Math.min(TRIAL_DAYS, Math.ceil((endMs - nowMs) / 86_400_000)));
      return {
        active: true,
        state: "trialing",
        daysRemaining,
        requiresPayment: false,
      };
    }
  }

  return {
    active: false,
    state: "expired",
    daysRemaining: 0,
    requiresPayment: true,
  };
}
