import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { workspaces } from "@/db/schema";
import { getPlanDefinition } from "./plans";
import { isValidUuid, workspaceAdvisoryLockKeys } from "./security";
import { appendAuditLedgerTx } from "./workspace-service";

export type PaymentProvider = "creem" | "dodo" | "stripe";

export interface StripeEventPayload {
  id: string;
  type: string;
  data?: {
    object?: {
      id?: string;
      status?: string | null;
      customer?: string | null;
      subscription?: string | null;
      payment_status?: string | null;
      metadata?: Record<string, string | undefined>;
    };
  };
}

export interface CreemWebhookPayload {
  id: string;
  eventType: string;
  created_at?: number;
  object?: {
    id?: string;
    status?: string | null;
    customer?: string | { id?: string | null; email?: string | null } | null;
    subscription?: string | { id?: string | null; status?: string | null } | null;
    order?: { status?: string | null } | null;
    metadata?: Record<string, string | undefined> | null;
  };
}

export interface DodoWebhookPayload {
  business_id?: string;
  type: string;
  timestamp?: string;
  data?: {
    payment_id?: string;
    subscription_id?: string | null;
    status?: string | null;
    customer?: {
      customer_id?: string | null;
      email?: string | null;
    } | null;
    metadata?: Record<string, string | undefined> | null;
  };
}

export type WebhookOutcome =
  | { status: "processed"; action: string }
  | { status: "duplicate" }
  | { status: "ignored_unpaid" }
  | { status: "ignored_event" };

type BillingTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function encodeProviderRef(provider: PaymentProvider, rawId: string | null | undefined): string | undefined {
  if (typeof rawId !== "string") return undefined;
  const trimmed = rawId.trim();
  if (!trimmed) return undefined;
  if (provider === "stripe") return trimmed;
  if (trimmed.startsWith(`${provider}:`)) return trimmed;
  return `${provider}:${trimmed}`;
}

export function parseProviderRef(stored: string | null | undefined): { provider: PaymentProvider; id: string } | null {
  if (typeof stored !== "string") return null;
  const trimmed = stored.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("creem:")) {
    return { provider: "creem", id: trimmed.slice("creem:".length) };
  }
  if (trimmed.startsWith("dodo:")) {
    return { provider: "dodo", id: trimmed.slice("dodo:".length) };
  }
  return { provider: "stripe", id: trimmed };
}

async function claimWebhookEventTx(tx: BillingTx, eventId: string, eventType: string): Promise<boolean> {
  const claimed = await tx.execute(sql`
    INSERT INTO processed_stripe_events (event_id, event_type)
    VALUES (${eventId}, ${eventType})
    ON CONFLICT (event_id) DO NOTHING
    RETURNING event_id
  `);
  return claimed.rows.length > 0;
}

async function applyWorkspaceUpgradeTx(
  tx: BillingTx,
  input: {
    workspaceId: string | undefined;
    plan: string | undefined;
    customerRef?: string;
    subscriptionRef?: string;
    ledgerDetail: Record<string, unknown>;
  },
): Promise<WebhookOutcome> {
  if (!isValidUuid(input.workspaceId)) {
    return { status: "ignored_event" };
  }

  const planDef = getPlanDefinition(input.plan ?? "solo");
  if (planDef.id === "free") {
    return { status: "ignored_event" };
  }

  const [k1, k2] = workspaceAdvisoryLockKeys(input.workspaceId);
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${k1}, ${k2})`);

  await tx
    .update(workspaces)
    .set({
      plan: planDef.id,
      subscriptionStatus: "active",
      maxSites: planDef.maxSites,
      whiteLabel: planDef.whiteLabel,
      stripeCustomerId: input.customerRef,
      stripeSubscriptionId: input.subscriptionRef,
    })
    .where(eq(workspaces.id, input.workspaceId));

  await appendAuditLedgerTx(tx, input.workspaceId, "BILLING_PLAN_UPGRADED", {
    plan: planDef.id,
    maxSites: planDef.maxSites,
    whiteLabel: planDef.whiteLabel,
    ...input.ledgerDetail,
  });

  return { status: "processed", action: `upgraded:${planDef.id}` };
}

async function downgradeWorkspaceToFreeTx(
  tx: BillingTx,
  input: {
    metaWorkspaceId: string | undefined;
    subscriptionRef: string | undefined;
    ledgerDetail: Record<string, unknown>;
  },
): Promise<WebhookOutcome> {
  let targetWorkspaceId: string | null = isValidUuid(input.metaWorkspaceId) ? input.metaWorkspaceId : null;

  if (!targetWorkspaceId && input.subscriptionRef) {
    const ws = await tx
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.stripeSubscriptionId, input.subscriptionRef))
      .limit(1);
    targetWorkspaceId = ws[0]?.id ?? null;
  }

  if (!targetWorkspaceId) {
    return { status: "ignored_event" };
  }

  const [k1, k2] = workspaceAdvisoryLockKeys(targetWorkspaceId);
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${k1}, ${k2})`);

  await tx
    .update(workspaces)
    .set({
      plan: "free",
      subscriptionStatus: "canceled",
      maxSites: 1,
      whiteLabel: false,
      trialEndsAt: new Date(0),
    })
    .where(eq(workspaces.id, targetWorkspaceId));

  await appendAuditLedgerTx(tx, targetWorkspaceId, "BILLING_SUBSCRIPTION_CANCELLED", input.ledgerDetail);

  return { status: "processed", action: "downgraded:free" };
}

export async function processStripeWebhookEvent(event: StripeEventPayload): Promise<WebhookOutcome> {
  await ensureSchemaReady();

  return db.transaction(async (tx) => {
    const isNew = await claimWebhookEventTx(tx, event.id, event.type);
    if (!isNew) {
      return { status: "duplicate" };
    }

    const obj = event.data?.object ?? {};

    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      if (obj.payment_status !== "paid") {
        return { status: "ignored_unpaid" };
      }

      return applyWorkspaceUpgradeTx(tx, {
        workspaceId: obj.metadata?.workspaceId,
        plan: obj.metadata?.plan,
        customerRef: encodeProviderRef("stripe", obj.customer),
        subscriptionRef: encodeProviderRef("stripe", obj.subscription),
        ledgerDetail: { provider: "stripe", stripeEventId: event.id },
      });
    }

    if (
      event.type === "customer.subscription.deleted" ||
      (event.type === "customer.subscription.updated" &&
        (obj.status === "canceled" || obj.status === "unpaid" || obj.status === "incomplete_expired"))
    ) {
      const subId =
        typeof obj.id === "string" ? obj.id : typeof obj.subscription === "string" ? obj.subscription : null;

      return downgradeWorkspaceToFreeTx(tx, {
        metaWorkspaceId: obj.metadata?.workspaceId,
        subscriptionRef: encodeProviderRef("stripe", subId),
        ledgerDetail: { provider: "stripe", stripeEventId: event.id },
      });
    }

    return { status: "ignored_event" };
  });
}

export async function processCreemWebhookEvent(event: CreemWebhookPayload): Promise<WebhookOutcome> {
  await ensureSchemaReady();

  return db.transaction(async (tx) => {
    const isNew = await claimWebhookEventTx(tx, `creem:${event.id}`, `creem:${event.eventType}`);
    if (!isNew) {
      return { status: "duplicate" };
    }

    const obj = event.object ?? {};
    const customerId =
      typeof obj.customer === "string" ? obj.customer : obj.customer?.id ?? null;
    const subscriptionId =
      typeof obj.subscription === "string"
        ? obj.subscription
        : obj.subscription?.id ?? (event.eventType.startsWith("subscription.") ? obj.id ?? null : null);

    if (event.eventType === "checkout.completed") {
      const orderStatus = obj.order?.status?.toLowerCase();
      const checkoutStatus = obj.status?.toLowerCase();
      const isPaidCheckout =
        checkoutStatus === "completed" && (!orderStatus || orderStatus === "paid");

      if (!isPaidCheckout) {
        return { status: "ignored_unpaid" };
      }

      return applyWorkspaceUpgradeTx(tx, {
        workspaceId: obj.metadata?.workspaceId,
        plan: obj.metadata?.plan,
        customerRef: encodeProviderRef("creem", customerId),
        subscriptionRef: encodeProviderRef("creem", subscriptionId),
        ledgerDetail: { provider: "creem", creemEventId: event.id },
      });
    }

    if (event.eventType === "subscription.paid" || event.eventType === "subscription.active") {
      const subStatus = obj.status?.toLowerCase();
      if (subStatus !== "active" && subStatus !== "paid") {
        return { status: "ignored_unpaid" };
      }

      return applyWorkspaceUpgradeTx(tx, {
        workspaceId: obj.metadata?.workspaceId,
        plan: obj.metadata?.plan,
        customerRef: encodeProviderRef("creem", customerId),
        subscriptionRef: encodeProviderRef("creem", subscriptionId),
        ledgerDetail: { provider: "creem", creemEventId: event.id },
      });
    }

    if (
      event.eventType === "subscription.canceled" ||
      event.eventType === "subscription.expired" ||
      event.eventType === "subscription.paused" ||
      event.eventType === "refund.created"
    ) {
      return downgradeWorkspaceToFreeTx(tx, {
        metaWorkspaceId: obj.metadata?.workspaceId,
        subscriptionRef: encodeProviderRef("creem", subscriptionId),
        ledgerDetail: { provider: "creem", creemEventId: event.id },
      });
    }

    return { status: "ignored_event" };
  });
}

export async function processDodoWebhookEvent(
  webhookId: string,
  event: DodoWebhookPayload,
): Promise<WebhookOutcome> {
  await ensureSchemaReady();

  return db.transaction(async (tx) => {
    const isNew = await claimWebhookEventTx(tx, `dodo:${webhookId}`, `dodo:${event.type}`);
    if (!isNew) {
      return { status: "duplicate" };
    }

    const data = event.data ?? {};
    const customerId = data.customer?.customer_id ?? null;
    const subscriptionId = data.subscription_id ?? null;

    if (event.type === "payment.succeeded") {
      const payStatus = data.status?.toLowerCase();
      if (payStatus && payStatus !== "succeeded") {
        return { status: "ignored_unpaid" };
      }

      return applyWorkspaceUpgradeTx(tx, {
        workspaceId: data.metadata?.workspaceId,
        plan: data.metadata?.plan,
        customerRef: encodeProviderRef("dodo", customerId),
        subscriptionRef: encodeProviderRef("dodo", subscriptionId),
        ledgerDetail: { provider: "dodo", dodoWebhookId: webhookId },
      });
    }

    if (event.type === "subscription.active" || event.type === "subscription.renewed") {
      const subStatus = data.status?.toLowerCase();
      if (subStatus !== "active") {
        return { status: "ignored_unpaid" };
      }

      return applyWorkspaceUpgradeTx(tx, {
        workspaceId: data.metadata?.workspaceId,
        plan: data.metadata?.plan,
        customerRef: encodeProviderRef("dodo", customerId),
        subscriptionRef: encodeProviderRef("dodo", subscriptionId),
        ledgerDetail: { provider: "dodo", dodoWebhookId: webhookId },
      });
    }

    if (
      event.type === "subscription.cancelled" ||
      event.type === "subscription.expired" ||
      event.type === "subscription.failed" ||
      event.type === "subscription.on_hold" ||
      event.type === "payment.refunded" ||
      event.type === "dispute.opened"
    ) {
      return downgradeWorkspaceToFreeTx(tx, {
        metaWorkspaceId: data.metadata?.workspaceId,
        subscriptionRef: encodeProviderRef("dodo", subscriptionId),
        ledgerDetail: { provider: "dodo", dodoWebhookId: webhookId },
      });
    }

    return { status: "ignored_event" };
  });
}
