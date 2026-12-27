import Stripe from "stripe";
import { parseProviderRef, type PaymentProvider } from "./billing-service";
import { getPlanDefinition, type PlanId } from "./plans";

export interface CheckoutSessionParams {
  plan: Exclude<PlanId, "free">;
  origin: string;
  workspaceId: string;
  userId: string;
  email: string;
  name: string;
  trialPeriodDays?: number;
}

export type CheckoutConfigResolution =
  | {
      ok: true;
      provider: PaymentProvider;
      apiKey: string;
      itemId: string;
    }
  | {
      ok: false;
      error: string;
      requiredEnvVars: string[];
    };

export function resolveCreemBaseUrl(apiKey: string): string {
  return apiKey.startsWith("creem_test_")
    ? "https://test-api.creem.io/v1"
    : "https://api.creem.io/v1";
}

export function resolveDodoBaseUrl(apiKey: string, env: Record<string, string | undefined> = process.env): string {
  const mode = env.DODO_PAYMENTS_ENVIRONMENT?.trim().toLowerCase();
  if (mode === "test_mode" || apiKey.startsWith("dodo_test_")) {
    return "https://test.dodopayments.com";
  }
  return "https://live.dodopayments.com";
}

export function resolveCheckoutConfig(
  plan: Exclude<PlanId, "free">,
  env: Record<string, string | undefined> = process.env,
): CheckoutConfigResolution {
  const planDef = getPlanDefinition(plan);
  const requested = env.PAYMENT_PROVIDER?.trim().toLowerCase();

  const tryCreem = (): CheckoutConfigResolution => {
    const apiKey = env.CREEM_API_KEY?.trim();
    const itemId = planDef.creemEnvKey ? env[planDef.creemEnvKey]?.trim() : undefined;
    if (apiKey && itemId) {
      return { ok: true, provider: "creem", apiKey, itemId };
    }
    return {
      ok: false,
      error: "Creem checkout keys are not yet configured on this deployment.",
      requiredEnvVars: ["CREEM_API_KEY", planDef.creemEnvKey ?? "CREEM_PRODUCT_SOLO"],
    };
  };

  const tryDodo = (): CheckoutConfigResolution => {
    const apiKey = env.DODO_PAYMENTS_API_KEY?.trim();
    const itemId = planDef.dodoEnvKey ? env[planDef.dodoEnvKey]?.trim() : undefined;
    if (apiKey && itemId) {
      return { ok: true, provider: "dodo", apiKey, itemId };
    }
    return {
      ok: false,
      error: "Dodo Payments checkout keys are not yet configured on this deployment.",
      requiredEnvVars: ["DODO_PAYMENTS_API_KEY", planDef.dodoEnvKey ?? "DODO_PRODUCT_SOLO"],
    };
  };

  const tryStripe = (): CheckoutConfigResolution => {
    const apiKey = env.STRIPE_SECRET_KEY?.trim();
    const itemId = planDef.stripeEnvKey ? env[planDef.stripeEnvKey]?.trim() : undefined;
    if (apiKey && itemId) {
      return { ok: true, provider: "stripe", apiKey, itemId };
    }
    return {
      ok: false,
      error: "Stripe checkout keys are not yet configured on this deployment.",
      requiredEnvVars: ["STRIPE_SECRET_KEY", planDef.stripeEnvKey ?? "STRIPE_PRICE_SOLO"],
    };
  };

  if (requested === "creem") return tryCreem();
  if (requested === "dodo") return tryDodo();
  if (requested === "stripe") return tryStripe();

  const creemRes = tryCreem();
  if (creemRes.ok) return creemRes;

  const dodoRes = tryDodo();
  if (dodoRes.ok) return dodoRes;

  const stripeRes = tryStripe();
  if (stripeRes.ok) return stripeRes;

  return {
    ok: false,
    error:
      "Billing gateway keys are not yet configured. Connect Creem (recommended 3.9%+$0.40 MoR for India), Dodo Payments, or Stripe.",
    requiredEnvVars: [
      "CREEM_API_KEY",
      planDef.creemEnvKey ?? "CREEM_PRODUCT_SOLO",
      "DODO_PAYMENTS_API_KEY",
      planDef.dodoEnvKey ?? "DODO_PRODUCT_SOLO",
      "STRIPE_SECRET_KEY",
      planDef.stripeEnvKey ?? "STRIPE_PRICE_SOLO",
    ],
  };
}

export async function createProviderCheckoutSession(
  params: CheckoutSessionParams,
  env: Record<string, string | undefined> = process.env,
): Promise<{ url: string; provider: PaymentProvider }> {
  const config = resolveCheckoutConfig(params.plan, env);
  if (!config.ok) {
    const err = new Error(config.error) as Error & { status?: number; requiredEnvVars?: string[] };
    err.status = 503;
    err.requiredEnvVars = config.requiredEnvVars;
    throw err;
  }

  const successUrl = `${params.origin}/dashboard?billing=success`;
  const cancelUrl = `${params.origin}/pricing?billing=cancelled`;
  const metadata = {
    workspaceId: params.workspaceId,
    plan: params.plan,
    userId: params.userId,
  };

  const trialDays =
    typeof params.trialPeriodDays === "number" && params.trialPeriodDays > 0
      ? Math.min(30, Math.floor(params.trialPeriodDays))
      : undefined;

  if (config.provider === "creem") {
    const res = await fetch(`${resolveCreemBaseUrl(config.apiKey)}/checkouts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": config.apiKey,
      },
      body: JSON.stringify({
        product_id: config.itemId,
        success_url: successUrl,
        ...(trialDays ? { trial_period_days: trialDays } : {}),
        customer: { email: params.email },
        metadata,
      }),
    });
    if (!res.ok) {
      throw new Error(`Creem checkout creation failed with HTTP ${res.status}`);
    }
    const json = (await res.json()) as { checkout_url?: string };
    if (!json.checkout_url) {
      throw new Error("Creem API response did not include checkout_url");
    }
    return { url: json.checkout_url, provider: "creem" };
  }

  if (config.provider === "dodo") {
    const res = await fetch(`${resolveDodoBaseUrl(config.apiKey, env)}/checkouts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        product_cart: [{ product_id: config.itemId, quantity: 1 }],
        ...(trialDays ? { subscription_data: { trial_period_days: trialDays } } : {}),
        customer: { email: params.email, name: params.name },
        return_url: successUrl,
        cancel_url: cancelUrl,
        metadata,
      }),
    });
    if (!res.ok) {
      throw new Error(`Dodo Payments checkout creation failed with HTTP ${res.status}`);
    }
    const json = (await res.json()) as { checkout_url?: string };
    if (!json.checkout_url) {
      throw new Error("Dodo Payments API response did not include checkout_url");
    }
    return { url: json.checkout_url, provider: "dodo" };
  }

  const stripe = new Stripe(config.apiKey);
  const checkoutSession = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: config.itemId, quantity: 1 }],
    customer_email: params.email,
    success_url: successUrl,
    cancel_url: cancelUrl,
    metadata,
    subscription_data: {
      ...(trialDays ? { trial_period_days: trialDays } : {}),
      metadata: {
        workspaceId: params.workspaceId,
        plan: params.plan,
      },
    },
  });

  if (!checkoutSession.url) {
    throw new Error("Stripe Checkout session did not return a URL");
  }
  return { url: checkoutSession.url, provider: "stripe" };
}

export async function createProviderPortalSession(
  storedCustomerRef: string,
  returnUrl: string,
  env: Record<string, string | undefined> = process.env,
): Promise<{ url: string; provider: PaymentProvider }> {
  const ref = parseProviderRef(storedCustomerRef);
  if (!ref) {
    const err = new Error("No active subscription customer found for this workspace.") as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }

  if (ref.provider === "creem") {
    const apiKey = env.CREEM_API_KEY?.trim();
    if (!apiKey) {
      const err = new Error("CREEM_API_KEY is not configured") as Error & { status?: number };
      err.status = 503;
      throw err;
    }
    const res = await fetch(`${resolveCreemBaseUrl(apiKey)}/customers/billing`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({ customer_id: ref.id }),
    });
    if (!res.ok) {
      throw new Error(`Creem billing portal failed with HTTP ${res.status}`);
    }
    const json = (await res.json()) as { customer_portal_link?: string; url?: string };
    const link = json.customer_portal_link || json.url;
    if (!link) {
      throw new Error("Creem billing portal response did not include customer_portal_link");
    }
    return { url: link, provider: "creem" };
  }

  if (ref.provider === "dodo") {
    const apiKey = env.DODO_PAYMENTS_API_KEY?.trim();
    if (!apiKey) {
      const err = new Error("DODO_PAYMENTS_API_KEY is not configured") as Error & { status?: number };
      err.status = 503;
      throw err;
    }
    const res = await fetch(
      `${resolveDodoBaseUrl(apiKey, env)}/customers/${encodeURIComponent(ref.id)}/customer_portal`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ return_url: returnUrl }),
      },
    );
    if (!res.ok) {
      throw new Error(`Dodo customer portal failed with HTTP ${res.status}`);
    }
    const json = (await res.json()) as { link?: string };
    if (!json.link) {
      throw new Error("Dodo customer portal response did not include link");
    }
    return { url: json.link, provider: "dodo" };
  }

  const stripeKey = env.STRIPE_SECRET_KEY?.trim();
  if (!stripeKey) {
    const err = new Error("Stripe billing is not yet configured") as Error & { status?: number };
    err.status = 503;
    throw err;
  }
  const stripe = new Stripe(stripeKey);
  const portal = await stripe.billingPortal.sessions.create({
    customer: ref.id,
    return_url: returnUrl,
  });
  return { url: portal.url, provider: "stripe" };
}
