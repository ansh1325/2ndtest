import crypto from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db, resetDbForTests } from "@/db";
import { ensureSchemaReady, resetSchemaBootstrapForTests } from "@/db/bootstrap";
import { auditLedger, sites, workspaces } from "@/db/schema";
import {
  processCreemWebhookEvent,
  processDodoWebhookEvent,
  processStripeWebhookEvent,
} from "@/lib/billing-service";
import { resolveCheckoutConfig } from "@/lib/payment-providers";
import { checkRateLimit } from "@/lib/rate-limit";
import { sha256Hex } from "@/lib/security";
import {
  appendAuditLedgerEntry,
  createMonitoredSiteAtomic,
  DuplicateSiteError,
  QuotaExceededError,
  TrialExpiredError,
} from "@/lib/workspace-service";

async function seedWorkspace(
  plan: "free" | "agency" = "free",
  maxSites = 1,
  options?: { subscriptionStatus?: "trialing" | "active" | "expired" | "canceled"; trialEndsAt?: Date },
) {
  await ensureSchemaReady();
  const [ws] = await db
    .insert(workspaces)
    .values({
      name: "Test Workspace",
      slug: `ws-${crypto.randomBytes(4).toString("hex")}`,
      plan,
      subscriptionStatus: options?.subscriptionStatus ?? (plan === "agency" ? "active" : "trialing"),
      trialEndsAt: options?.trialEndsAt ?? new Date(Date.now() + 14 * 86_400_000),
      maxSites,
      whiteLabel: plan === "agency",
    })
    .returning();
  return ws;
}

describe("Concurrency locks, Quota enforcement, Webhook idempotency & Tenant isolation", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = "pglite://memory";
    resetSchemaBootstrapForTests();
    await resetDbForTests();
    await ensureSchemaReady();
  }, 30_000);

  beforeEach(async () => {
    await db.execute(
      sql`TRUNCATE TABLE workspace_members, sessions, scan_reports, sites, audit_ledger, workspaces, users, processed_stripe_events, rate_limit_buckets RESTART IDENTITY CASCADE`,
    );
  }, 15_000);

  afterAll(async () => {
    await resetDbForTests();
  }, 15_000);

  it("enforces maxSites quota under 5 concurrent creation requests via pg_advisory_xact_lock", async () => {
    const ws = await seedWorkspace("free", 1);

    const outcomes = await Promise.allSettled(
      [1, 2, 3, 4, 5].map((i) =>
        createMonitoredSiteAtomic({
          workspaceId: ws.id,
          name: `Client ${i}`,
          url: `https://client${i}.example.com`,
        }),
      ),
    );

    const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
    const rejected = outcomes.filter((o) => o.status === "rejected");

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(4);
    for (const item of rejected) {
      expect((item as PromiseRejectedResult).reason).toBeInstanceOf(QuotaExceededError);
    }

    const stored = await db.select().from(sites).where(eq(sites.workspaceId, ws.id));
    expect(stored.length).toBe(1);
  });

  it("maintains unbroken SHA-256 hash chain under 8 concurrent audit_ledger writes", async () => {
    const ws = await seedWorkspace("agency", 25);

    await Promise.all(
      [1, 2, 3, 4, 5, 6, 7, 8].map((n) =>
        appendAuditLedgerEntry(ws.id, "TEST_EVENT", { seq: n }),
      ),
    );

    const rows = await db
      .select()
      .from(auditLedger)
      .where(eq(auditLedger.workspaceId, ws.id))
      .orderBy(asc(auditLedger.createdAt), asc(auditLedger.id));

    expect(rows.length).toBe(8);

    let expectedPrev = "GENESIS";
    for (const row of rows) {
      expect(row.prevHash).toBe(expectedPrev);
      const recomputed = sha256Hex(
        `${row.prevHash}:${row.workspaceId}:${row.eventType}:${row.payloadJson}:${row.id}`,
      );
      expect(row.eventHash).toBe(recomputed);
      expectedPrev = row.eventHash;
    }
  });

  it("requires payment_status === 'paid' and enforces idempotency on Stripe webhook replay", async () => {
    const ws = await seedWorkspace("free", 1);

    const unpaidOutcome = await processStripeWebhookEvent({
      id: "evt_unpaid_1",
      type: "checkout.session.completed",
      data: {
        object: {
          payment_status: "unpaid",
          metadata: { workspaceId: ws.id, plan: "agency" },
        },
      },
    });
    expect(unpaidOutcome).toEqual({ status: "ignored_unpaid" });

    const stillFree = await db.select().from(workspaces).where(eq(workspaces.id, ws.id));
    expect(stillFree[0].plan).toBe("free");

    const paidEvent = {
      id: "evt_paid_1",
      type: "checkout.session.completed",
      data: {
        object: {
          customer: "cus_123",
          subscription: "sub_123",
          payment_status: "paid",
          metadata: { workspaceId: ws.id, plan: "agency" },
        },
      },
    };

    const first = await processStripeWebhookEvent(paidEvent);
    expect(first).toEqual({ status: "processed", action: "upgraded:agency" });

    const second = await processStripeWebhookEvent(paidEvent);
    expect(second).toEqual({ status: "duplicate" });

    const upgraded = await db.select().from(workspaces).where(eq(workspaces.id, ws.id));
    expect(upgraded[0].plan).toBe("agency");
    expect(upgraded[0].maxSites).toBe(25);
    expect(upgraded[0].whiteLabel).toBe(true);

    const ledgerRows = await db
      .select()
      .from(auditLedger)
      .where(and(eq(auditLedger.workspaceId, ws.id), eq(auditLedger.eventType, "BILLING_PLAN_UPGRADED")));
    expect(ledgerRows.length).toBe(1);
  });

  it("isolates tenant site records strictly by workspaceId", async () => {
    const wsA = await seedWorkspace("free", 5);
    const wsB = await seedWorkspace("free", 5);

    const siteA = await createMonitoredSiteAtomic({
      workspaceId: wsA.id,
      name: "Tenant A Site",
      url: "https://tenanta.example.com",
    });

    const crossRead = await db
      .select()
      .from(sites)
      .where(and(eq(sites.id, siteA.id), eq(sites.workspaceId, wsB.id)));
    expect(crossRead.length).toBe(0);
  });

  it("enforces persistent Postgres rate limits", async () => {
    const r1 = await checkRateLimit("test:ip:1", 2, 60_000);
    const r2 = await checkRateLimit("test:ip:1", 2, 60_000);
    const r3 = await checkRateLimit("test:ip:1", 2, 60_000);

    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
  });

  it("enforces Creem & Dodo paid verification, idempotency, cancellation, and Stripe-ready provider switching", async () => {
    const wsCreem = await seedWorkspace("free", 1);

    const creemUnpaid = await processCreemWebhookEvent({
      id: "evt_creem_unpaid",
      eventType: "checkout.completed",
      object: {
        status: "pending",
        order: { status: "unpaid" },
        metadata: { workspaceId: wsCreem.id, plan: "solo" },
      },
    });
    expect(creemUnpaid).toEqual({ status: "ignored_unpaid" });

    const creemPaidEvent = {
      id: "evt_creem_paid_1",
      eventType: "checkout.completed",
      object: {
        status: "completed",
        order: { status: "paid" },
        customer: { id: "cust_creem_1" },
        subscription: { id: "sub_creem_1" },
        metadata: { workspaceId: wsCreem.id, plan: "solo" },
      },
    };
    expect(await processCreemWebhookEvent(creemPaidEvent)).toEqual({
      status: "processed",
      action: "upgraded:solo",
    });
    expect(await processCreemWebhookEvent(creemPaidEvent)).toEqual({ status: "duplicate" });

    const creemUpgraded = await db.select().from(workspaces).where(eq(workspaces.id, wsCreem.id));
    expect(creemUpgraded[0].plan).toBe("solo");
    expect(creemUpgraded[0].maxSites).toBe(5);
    expect(creemUpgraded[0].stripeCustomerId).toBe("creem:cust_creem_1");
    expect(creemUpgraded[0].stripeSubscriptionId).toBe("creem:sub_creem_1");

    expect(
      await processCreemWebhookEvent({
        id: "evt_creem_cancel_1",
        eventType: "subscription.canceled",
        object: {
          id: "sub_creem_1",
          status: "canceled",
        },
      }),
    ).toEqual({ status: "processed", action: "downgraded:free" });

    const creemDowngraded = await db.select().from(workspaces).where(eq(workspaces.id, wsCreem.id));
    expect(creemDowngraded[0].plan).toBe("free");

    const wsDodo = await seedWorkspace("free", 1);
    expect(
      await processDodoWebhookEvent("msg_dodo_unpaid", {
        type: "subscription.active",
        data: {
          subscription_id: "sub_dodo_1",
          status: "on_hold",
          customer: { customer_id: "cus_dodo_1" },
          metadata: { workspaceId: wsDodo.id, plan: "scale" },
        },
      }),
    ).toEqual({ status: "ignored_unpaid" });

    const dodoPaidEvent = {
      type: "subscription.active",
      data: {
        subscription_id: "sub_dodo_1",
        status: "active",
        customer: { customer_id: "cus_dodo_1" },
        metadata: { workspaceId: wsDodo.id, plan: "scale" },
      },
    };
    expect(await processDodoWebhookEvent("msg_dodo_paid_1", dodoPaidEvent)).toEqual({
      status: "processed",
      action: "upgraded:scale",
    });
    expect(await processDodoWebhookEvent("msg_dodo_paid_1", dodoPaidEvent)).toEqual({
      status: "duplicate",
    });

    const dodoUpgraded = await db.select().from(workspaces).where(eq(workspaces.id, wsDodo.id));
    expect(dodoUpgraded[0].plan).toBe("scale");
    expect(dodoUpgraded[0].maxSites).toBe(100);
    expect(dodoUpgraded[0].stripeCustomerId).toBe("dodo:cus_dodo_1");

    const multiEnv = {
      CREEM_API_KEY: "creem_test_123",
      CREEM_PRODUCT_AGENCY: "prod_creem_ag",
      DODO_PAYMENTS_API_KEY: "dodo_test_123",
      DODO_PRODUCT_AGENCY: "pdt_dodo_ag",
      STRIPE_SECRET_KEY: "sk_test_123",
      STRIPE_PRICE_AGENCY: "price_stripe_ag",
    };
    expect(resolveCheckoutConfig("agency", multiEnv)).toMatchObject({
      ok: true,
      provider: "creem",
    });
    expect(
      resolveCheckoutConfig("agency", { ...multiEnv, PAYMENT_PROVIDER: "stripe" }),
    ).toMatchObject({
      ok: true,
      provider: "stripe",
    });
    expect(
      resolveCheckoutConfig("agency", { ...multiEnv, PAYMENT_PROVIDER: "dodo" }),
    ).toMatchObject({
      ok: true,
      provider: "dodo",
    });
  });

  it("blocks expired 14-day trials with TrialExpiredError and unlocks upon verified payment webhook", async () => {
    const expiredWs = await seedWorkspace("free", 5, {
      subscriptionStatus: "trialing",
      trialEndsAt: new Date(Date.now() - 60_000),
    });

    await expect(
      createMonitoredSiteAtomic({
        workspaceId: expiredWs.id,
        name: "Expired Blocked Site",
        url: "https://expired.example.com",
      }),
    ).rejects.toThrow(TrialExpiredError);

    const outcome = await processCreemWebhookEvent({
      id: "evt_creem_unlock_1",
      eventType: "checkout.completed",
      object: {
        status: "completed",
        order: { status: "paid" },
        customer: { id: "cust_unlock_1" },
        subscription: { id: "sub_unlock_1" },
        metadata: { workspaceId: expiredWs.id, plan: "solo" },
      },
    });
    expect(outcome).toEqual({ status: "processed", action: "upgraded:solo" });

    const createdAfterPay = await createMonitoredSiteAtomic({
      workspaceId: expiredWs.id,
      name: "Paid Restored Site",
      url: "https://restored.example.com",
    });
    expect(createdAfterPay.hostname).toBe("restored.example.com");

    // Duplicate normalized URL blocked cleanly under concurrency
    const dupResults = await Promise.allSettled([
      createMonitoredSiteAtomic({
        workspaceId: expiredWs.id,
        name: "Restored Copy 1",
        url: "https://restored.example.com/",
      }),
      createMonitoredSiteAtomic({
        workspaceId: expiredWs.id,
        name: "Restored Copy 2",
        url: "https://restored.example.com",
      }),
    ]);
    expect(dupResults.every((r) => r.status === "rejected" && r.reason instanceof DuplicateSiteError)).toBe(true);

    // Refund / delinquency webhooks downgrade active workspaces cleanly
    expect(
      await processCreemWebhookEvent({
        id: "evt_creem_refund_1",
        eventType: "refund.created",
        object: { subscription: { id: "sub_unlock_1" } },
      }),
    ).toEqual({ status: "processed", action: "downgraded:free" });

    const postRefund = await db.select().from(workspaces).where(eq(workspaces.id, expiredWs.id));
    expect(postRefund[0].subscriptionStatus).toBe("canceled");
  });
});
