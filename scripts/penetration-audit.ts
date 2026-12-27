import assert from "node:assert/strict";
import crypto from "node:crypto";

const BASE_URL = process.env.PEN_BASE_URL || "http://127.0.0.1:3000";
const CRON_SECRET = process.env.CRON_SECRET || "pen-test-cron-secret-32chars-minimum";
const CI_SECRET = process.env.CI_INGEST_SECRET || "pen-test-ci-secret-32chars-minimum";
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "whsec_pen_test_secret_32chars_min";
const CREEM_WEBHOOK_SECRET = process.env.CREEM_WEBHOOK_SECRET || "creem_pen_test_secret_32chars_min";
const DODO_WEBHOOK_SECRET =
  process.env.DODO_PAYMENTS_WEBHOOK_KEY || "whsec_ZG9kb19wZW5fdGVzdF9zZWNyZXRfMzJjaGFyc19taW4=";

function extractCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  assert.ok(setCookie, "Expected set-cookie header on auth response");
  return setCookie.split(";")[0];
}

async function run() {
  console.log(`Running live HTTP penetration audit against ${BASE_URL}...`);

  // 1. Security Headers + Powered-By check
  const homeRes = await fetch(`${BASE_URL}/`);
  assert.equal(homeRes.status, 200);
  assert.ok(homeRes.headers.get("content-security-policy"), "Missing CSP header");
  assert.equal(homeRes.headers.get("x-frame-options"), "DENY");
  assert.equal(homeRes.headers.get("x-content-type-options"), "nosniff");
  assert.ok(homeRes.headers.get("strict-transport-security"), "Missing HSTS header");
  assert.equal(homeRes.headers.get("x-powered-by"), null, "X-Powered-By must be stripped");

  // 2. Health endpoint
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as { ok: boolean };
  assert.equal(healthJson.ok, true);

  // 3. SSRF live rejections
  for (const badUrl of [
    "http://127.0.0.1:3000/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::ffff:127.0.0.1]/",
    "http://metadata.google.internal/",
    "https://example.com:8443/",
  ]) {
    const ssrfRes = await fetch(`${BASE_URL}/api/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: badUrl }),
    });
    assert.equal(ssrfRes.status, 400, `Expected 400 SSRF block for ${badUrl}, got ${ssrfRes.status}`);
  }

  // 4. CSRF live rejections
  const csrfCross = await fetch(`${BASE_URL}/api/scan`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "sec-fetch-site": "cross-site",
      origin: "http://127.0.0.1:3000",
    },
    body: JSON.stringify({ url: "https://example.com" }),
  });
  assert.equal(csrfCross.status, 403);

  const csrfOriginMismatch = await fetch(`${BASE_URL}/api/scan`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      origin: "https://evil.attacker.example",
    },
    body: JSON.stringify({ url: "https://example.com" }),
  });
  assert.equal(csrfOriginMismatch.status, 403);

  const csrfForwardedPoison = await fetch(`${BASE_URL}/api/scan`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-host": "evil.attacker.example",
      origin: "https://evil.attacker.example",
    },
    body: JSON.stringify({ url: "https://example.com" }),
  });
  assert.equal(csrfForwardedPoison.status, 403);

  const csrfBrowserNoOrigin = await fetch(`${BASE_URL}/api/scan`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0",
    },
    body: JSON.stringify({ url: "https://example.com" }),
  });
  assert.equal(csrfBrowserNoOrigin.status, 403);

  // 5. Auth + Concurrent Quota + Multi-Tenant IDOR Isolation
  const unauthSites = await fetch(`${BASE_URL}/api/sites`);
  assert.equal(unauthSites.status, 401);

  const emailA = `pen-a-${Date.now()}@example.com`;
  const signupA = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: emailA,
      name: "Pen Tester A",
      password: "PenPassword!1234",
      workspaceName: "Pen Workspace A",
    }),
  });
  assert.equal(signupA.status, 201);
  const jsonA = (await signupA.json()) as { workspace: { id: string } };
  const cookieA = extractCookie(signupA);

  // Concurrent site creations against 14-day trial maxSites=5 quota
  const concurrentCreates = await Promise.all(
    [1, 2, 3, 4, 5, 6, 7].map((i) =>
      fetch(`${BASE_URL}/api/sites`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieA },
        body: JSON.stringify({ name: `Concurrent ${i}`, url: `https://site${i}.example.com` }),
      }),
    ),
  );
  const statuses = concurrentCreates.map((r) => r.status);
  assert.equal(statuses.filter((s) => s === 201).length, 5, `Expected 5 created on 14-day trial, got ${statuses.join(",")}`);
  assert.equal(statuses.filter((s) => s === 403).length, 2, `Expected 2 quota 403s, got ${statuses.join(",")}`);

  const listA = await fetch(`${BASE_URL}/api/sites`, { headers: { Cookie: cookieA } });
  const listAJson = (await listA.json()) as { sites: Array<{ id: string }> };
  const siteAId = listAJson.sites[0].id;

  // Duplicate domain in same workspace rejected with 409 Conflict
  const dupRes = await fetch(`${BASE_URL}/api/sites`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieA },
    body: JSON.stringify({ name: "Duplicate Test", url: "https://site1.example.com" }),
  });
  assert.equal(dupRes.status, 409);

  // User B IDOR checks against User A's siteId
  const emailB = `pen-b-${Date.now()}@example.com`;
  const signupB = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: emailB,
      name: "Pen Tester B",
      password: "PenPassword!1234",
    }),
  });
  assert.equal(signupB.status, 201);
  const cookieB = extractCookie(signupB);

  const idorGet = await fetch(`${BASE_URL}/api/sites/${siteAId}`, { headers: { Cookie: cookieB } });
  assert.equal(idorGet.status, 404);
  const idorPatch = await fetch(`${BASE_URL}/api/sites/${siteAId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookieB },
    body: JSON.stringify({ name: "Hacked" }),
  });
  assert.equal(idorPatch.status, 404);
  const idorDelete = await fetch(`${BASE_URL}/api/sites/${siteAId}`, {
    method: "DELETE",
    headers: { Cookie: cookieB },
  });
  assert.equal(idorDelete.status, 404);

  // 6. Untrusted X-Forwarded-Host header rejected immediately at CSRF gate with 403
  const evilCheckout = await fetch(`${BASE_URL}/api/billing/checkout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieA,
      "x-forwarded-host": "evil-phisher.com",
    },
    body: JSON.stringify({ plan: "agency" }),
  });
  assert.equal(evilCheckout.status, 403);

  // 7. Stripe webhook forged HMAC, unpaid rejection, paid upgrade, and replay idempotency
  const forgedWebhook = await fetch(`${BASE_URL}/api/webhooks/stripe`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": `t=${Math.floor(Date.now() / 1000)},v1=0000000000000000`,
    },
    body: JSON.stringify({ id: "evt_forged", type: "checkout.session.completed" }),
  });
  assert.equal(forgedWebhook.status, 400);

  const ts = Math.floor(Date.now() / 1000);
  const paidPayload = JSON.stringify({
    id: `evt_pen_paid_${ts}`,
    type: "checkout.session.completed",
    data: {
      object: {
        customer: "cus_pen_1",
        subscription: "sub_pen_1",
        payment_status: "paid",
        metadata: { workspaceId: jsonA.workspace.id, plan: "agency" },
      },
    },
  });
  const paidSig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(`${ts}.${paidPayload}`).digest("hex");

  const validWebhook = await fetch(`${BASE_URL}/api/webhooks/stripe`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": `t=${ts},v1=${paidSig}`,
    },
    body: paidPayload,
  });
  assert.equal(validWebhook.status, 200);
  const validHookJson = (await validWebhook.json()) as { outcome: { status: string } };
  assert.equal(validHookJson.outcome.status, "processed");

  const replayWebhook = await fetch(`${BASE_URL}/api/webhooks/stripe`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": `t=${ts},v1=${paidSig}`,
    },
    body: paidPayload,
  });
  assert.equal(replayWebhook.status, 200);
  const replayHookJson = (await replayWebhook.json()) as { outcome: { status: string } };
  assert.equal(replayHookJson.outcome.status, "duplicate");

  // 7b. Creem & Dodo webhook forged HMAC rejection, valid processing & replay idempotency
  const forgedCreem = await fetch(`${BASE_URL}/api/webhooks/creem`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "creem-signature": "0".repeat(64),
    },
    body: JSON.stringify({ id: "evt_creem_forged", eventType: "checkout.completed" }),
  });
  assert.equal(forgedCreem.status, 400);

  const creemPayload = JSON.stringify({
    id: `evt_creem_pen_${ts}`,
    eventType: "checkout.completed",
    object: {
      status: "completed",
      order: { status: "paid" },
      customer: { id: "cust_creem_pen_1" },
      subscription: { id: "sub_creem_pen_1" },
      metadata: { workspaceId: jsonA.workspace.id, plan: "agency" },
    },
  });
  const creemSig = crypto
    .createHmac("sha256", CREEM_WEBHOOK_SECRET)
    .update(creemPayload, "utf8")
    .digest("hex");

  const validCreem = await fetch(`${BASE_URL}/api/webhooks/creem`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "creem-signature": creemSig,
    },
    body: creemPayload,
  });
  assert.equal(validCreem.status, 200);
  const validCreemJson = (await validCreem.json()) as { outcome: { status: string } };
  assert.equal(validCreemJson.outcome.status, "processed");

  const replayCreem = await fetch(`${BASE_URL}/api/webhooks/creem`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "creem-signature": creemSig,
    },
    body: creemPayload,
  });
  assert.equal(replayCreem.status, 200);
  const replayCreemJson = (await replayCreem.json()) as { outcome: { status: string } };
  assert.equal(replayCreemJson.outcome.status, "duplicate");

  const dodoMsgId = `msg_dodo_pen_${ts}`;
  const forgedDodo = await fetch(`${BASE_URL}/api/webhooks/dodo`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "webhook-id": dodoMsgId,
      "webhook-timestamp": String(ts),
      "webhook-signature": "v1,Zm9yZ2Vk",
    },
    body: JSON.stringify({ type: "subscription.active" }),
  });
  assert.equal(forgedDodo.status, 400);

  const dodoPayload = JSON.stringify({
    type: "subscription.active",
    data: {
      subscription_id: "sub_dodo_pen_1",
      status: "active",
      customer: { customer_id: "cus_dodo_pen_1" },
      metadata: { workspaceId: jsonA.workspace.id, plan: "scale" },
    },
  });
  const dodoSecretBytes = Buffer.from(DODO_WEBHOOK_SECRET.replace(/^whsec_/, ""), "base64");
  const dodoSig = crypto
    .createHmac("sha256", dodoSecretBytes)
    .update(`${dodoMsgId}.${ts}.${dodoPayload}`, "utf8")
    .digest("base64");

  const validDodo = await fetch(`${BASE_URL}/api/webhooks/dodo`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "webhook-id": dodoMsgId,
      "webhook-timestamp": String(ts),
      "webhook-signature": `v1,${dodoSig}`,
    },
    body: dodoPayload,
  });
  assert.equal(validDodo.status, 200);
  const validDodoJson = (await validDodo.json()) as { outcome: { status: string } };
  assert.equal(validDodoJson.outcome.status, "processed");

  const replayDodo = await fetch(`${BASE_URL}/api/webhooks/dodo`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "webhook-id": dodoMsgId,
      "webhook-timestamp": String(ts),
      "webhook-signature": `v1,${dodoSig}`,
    },
    body: dodoPayload,
  });
  assert.equal(replayDodo.status, 200);
  const replayDodoJson = (await replayDodo.json()) as { outcome: { status: string } };
  assert.equal(replayDodoJson.outcome.status, "duplicate");

  // 8. Cron auth check
  const cronBad = await fetch(`${BASE_URL}/api/cron/monitor`, {
    method: "POST",
    headers: { Authorization: "Bearer wrong-secret" },
  });
  assert.equal(cronBad.status, 401);

  const cronOk = await fetch(`${BASE_URL}/api/cron/monitor`, {
    method: "POST",
    headers: { Authorization: `Bearer ${CRON_SECRET}` },
  });
  assert.equal(cronOk.status, 200);

  // 9. CI audit endpoint never hardcodes positive compliance booleans
  const ciRes = await fetch(`${BASE_URL}/api/ci/audit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${CI_SECRET}`,
    },
    body: JSON.stringify({
      workspaceId: jsonA.workspace.id,
      siteId: siteAId,
      targetUrl: "https://site1.example.com",
      html: "<html><head><script src='https://connect.facebook.net/en_US/fbevents.js'></script></head><body></body></html>",
    }),
  });
  assert.equal(ciRes.status, 201);
  const ciJson = (await ciRes.json()) as {
    audit: { consentModeV2Present: boolean; hasAdUserData: boolean };
  };
  assert.equal(ciJson.audit.consentModeV2Present, false);
  assert.equal(ciJson.audit.hasAdUserData, false);

  // 10. Webhook body size limit check (>512 KB rejected with 413)
  const oversizedRes = await fetch(`${BASE_URL}/api/webhooks/creem`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "creem-signature": "0".repeat(64),
    },
    body: "a".repeat(520 * 1024),
  });
  assert.equal(oversizedRes.status, 413);

  // 11. Logout invalidates session token
  const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
    method: "POST",
    headers: { Cookie: cookieA },
  });
  assert.equal(logoutRes.status, 200);

  const afterLogout = await fetch(`${BASE_URL}/api/sites`, { headers: { Cookie: cookieA } });
  assert.equal(afterLogout.status, 401);

  console.log("ALL LIVE HTTP PENETRATION CHECKS PASSED (11/11)!");
}

run().catch((err) => {
  console.error("PENETRATION AUDIT FAILED:", err);
  process.exit(1);
});
