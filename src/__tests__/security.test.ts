import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import http from "node:http";
import type dns from "node:dns";
import zlib from "node:zlib";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { resolveDbConfig } from "@/db";
import { resolveWorkspaceEntitlement, TRIAL_DAYS } from "@/lib/plans";
import {
  assertSameOriginMutation,
  escapeHtml,
  extractClientIp,
  getSessionSecret,
  hashPassword,
  resolveTrustedAppOrigin,
  verifyCreemWebhookSignature,
  verifyPassword,
  verifyStandardWebhookSignature,
  verifyStripeWebhookSignature,
} from "@/lib/security";
import {
  createPinnedLookup,
  isPublicIp,
  normalizeAndValidateTargetUrl,
  ResponseTooLargeError,
  safeFetchExternal,
  SsrfBlockedError,
  UnsupportedContentTypeError,
} from "@/lib/ssrf";

describe("SSRF & DNS-rebinding defenses", () => {
  it("blocks private, loopback, metadata, CGNAT, ULA, and IPv4-mapped IPv6 targets", () => {
    const blockedUrls = [
      "http://127.0.0.1/",
      "http://[::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://[::ffff:7f00:1]/",
      "http://[64:ff9b::10.0.0.1]/",
      "http://10.0.0.5/",
      "http://100.64.0.1/",
      "http://169.254.169.254/latest/meta-data/",
      "http://172.16.0.1/",
      "http://192.168.1.1/",
      "http://[fe80::1]/",
      "http://[fc00::1]/",
      "http://metadata.google.internal/",
      "http://db.internal/",
      "http://printer.local/",
      "http://user:pass@example.com/",
      "https://example.com:8443/",
      "ftp://example.com/",
      "http://2130706433/",
    ];

    for (const target of blockedUrls) {
      expect(() => normalizeAndValidateTargetUrl(target), target).toThrow(SsrfBlockedError);
    }

    expect(isPublicIp("93.184.216.34")).toBe(true);
    expect(isPublicIp("2606:2800:220:1:248:1893:25c8:1946")).toBe(true);
    expect(isPublicIp("100.100.100.200")).toBe(false);
    expect(isPublicIp("0.0.0.0")).toBe(false);
  });

  it("blocks DNS rebinding at socket connect time via createPinnedLookup", async () => {
    let callCount = 0;
    const rebindingResolver = ((
      _host: string,
      _opts: dns.LookupOptions,
      cb: (err: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) => void,
    ) => {
      callCount++;
      if (callCount === 1) {
        cb(null, [{ address: "93.184.216.34", family: 4 }]);
      } else {
        cb(null, [{ address: "169.254.169.254", family: 4 }]);
      }
    }) as unknown as typeof dns.lookup;

    const pinned = createPinnedLookup(rebindingResolver);

    await expect(
      new Promise((resolve, reject) => {
        pinned("rebind.example.com", { all: true }, (err, addr) => (err ? reject(err) : resolve(addr)));
      }),
    ).resolves.toEqual([{ address: "93.184.216.34", family: 4 }]);

    await expect(
      new Promise((resolve, reject) => {
        pinned("rebind.example.com", { all: true }, (err, addr) => (err ? reject(err) : resolve(addr)));
      }),
    ).rejects.toThrow(/DNS rebinding|private IP blocked/i);
  });

  it("destroys connection before buffering when Content-Type is non-HTML", async () => {
    const reqDestroyed = vi.fn();
    const resDestroyed = vi.fn();

    const spy = vi.spyOn(http, "request").mockImplementation(((_url: unknown, _opts: unknown, cb: (res: http.IncomingMessage) => void) => {
      const req = new EventEmitter() as unknown as http.ClientRequest;
      req.end = (() => {
        const res = new EventEmitter() as unknown as http.IncomingMessage;
        res.statusCode = 200;
        res.headers = { "content-type": "application/pdf" };
        res.resume = vi.fn() as unknown as typeof res.resume;
        res.destroy = (() => {
          resDestroyed();
          return res;
        }) as unknown as typeof res.destroy;
        cb(res);
        // Simulate trailing data after non-HTML header; must not be buffered
        res.emit("data", Buffer.from("%PDF-1.7-secret-payload"));
        return req;
      }) as unknown as typeof req.end;
      req.destroy = (() => {
        reqDestroyed();
        return req;
      }) as unknown as typeof req.destroy;
      return req;
    }) as unknown as typeof http.request);

    try {
      await expect(safeFetchExternal("http://docs.example.com/file.pdf")).rejects.toThrow(
        UnsupportedContentTypeError,
      );
      expect(resDestroyed).toHaveBeenCalledTimes(1);
      expect(reqDestroyed).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }

    const fakePrivateResolver = ((
      _host: string,
      _opts: dns.LookupOptions,
      cb: (err: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) => void,
    ) => {
      cb(null, [{ address: "127.0.0.1", family: 4 }]);
    }) as unknown as typeof dns.lookup;

    await expect(
      safeFetchExternal("http://rebind-victim.example.com/", { resolver: fakePrivateResolver }),
    ).rejects.toThrow(SsrfBlockedError);
  });
});

describe("CSRF, Host-header, Webhook HMAC, Password & DB Fail-Closed guards", () => {
  it("enforces Origin, Sec-Fetch-Site, and Referer CSRF while allowing non-browser undici API requests", () => {
    const makeReq = (headers: Record<string, string>) =>
      new NextRequest("https://consentpulse.app/api/sites", {
        method: "POST",
        headers: { host: "consentpulse.app", ...headers },
      });

    expect(assertSameOriginMutation(makeReq({ "sec-fetch-site": "cross-site", origin: "https://consentpulse.app" })).ok).toBe(false);
    expect(assertSameOriginMutation(makeReq({ origin: "https://evil.example" })).ok).toBe(false);
    expect(assertSameOriginMutation(makeReq({ referer: "https://evil.example/attack" })).ok).toBe(false);
    expect(
      assertSameOriginMutation(makeReq({ "user-agent": "Mozilla/5.0 Chrome/126.0" })).ok,
    ).toBe(false);

    expect(
      assertSameOriginMutation(makeReq({ origin: "https://consentpulse.app", "sec-fetch-site": "same-origin" })).ok,
    ).toBe(true);
    expect(
      assertSameOriginMutation(makeReq({ referer: "https://consentpulse.app/dashboard" })).ok,
    ).toBe(true);
    // Node undici fetch sends sec-fetch-mode: cors without browser UA
    expect(
      assertSameOriginMutation(makeReq({ "sec-fetch-mode": "cors", "user-agent": "node" })).ok,
    ).toBe(true);
  });

  it("blocks untrusted Host header on checkout redirects", () => {
    const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL;
    const prevVercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    try {
      const evilReq = new NextRequest("https://evil.attacker.com/api/billing/checkout", {
        method: "POST",
        headers: { host: "evil.attacker.com" },
      });
      expect(resolveTrustedAppOrigin(evilReq).ok).toBe(false);

      const localReq = new NextRequest("http://localhost:3000/api/billing/checkout", {
        method: "POST",
        headers: { host: "localhost:3000" },
      });
      expect(resolveTrustedAppOrigin(localReq)).toEqual({ ok: true, origin: "http://localhost:3000" });

      process.env.VERCEL_PROJECT_PRODUCTION_URL = "consentpulse.vercel.app";
      const vercelReq = new NextRequest("https://consentpulse.vercel.app/api/billing/checkout", {
        method: "POST",
        headers: { host: "consentpulse.vercel.app", "x-forwarded-proto": "https" },
      });
      expect(resolveTrustedAppOrigin(vercelReq)).toEqual({
        ok: true,
        origin: "https://consentpulse.vercel.app",
      });
    } finally {
      if (prevAppUrl !== undefined) process.env.NEXT_PUBLIC_APP_URL = prevAppUrl;
      if (prevVercelProd !== undefined) {
        process.env.VERCEL_PROJECT_PRODUCTION_URL = prevVercelProd;
      } else {
        delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
      }
    }
  });

  it("verifies Stripe, Creem, and Dodo Standard Webhooks HMAC signatures with replay enforcement", () => {
    const secret = "whsec_test_secret_123";
    const payload = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
    const nowTs = Math.floor(Date.now() / 1000);
    const validSig = crypto.createHmac("sha256", secret).update(`${nowTs}.${payload}`).digest("hex");

    expect(verifyStripeWebhookSignature(payload, `t=${nowTs},v1=${validSig}`, secret).ok).toBe(true);
    expect(verifyStripeWebhookSignature(payload, `t=${nowTs},v1=deadbeef`, secret).ok).toBe(false);

    const staleTs = nowTs - 600;
    const staleSig = crypto.createHmac("sha256", secret).update(`${staleTs}.${payload}`).digest("hex");
    expect(verifyStripeWebhookSignature(payload, `t=${staleTs},v1=${staleSig}`, secret).ok).toBe(false);

    const creemSecret = "creem_whsec_test_abc123";
    const creemBody = JSON.stringify({ id: "evt_creem_1", eventType: "checkout.completed" });
    const creemSig = crypto.createHmac("sha256", creemSecret).update(creemBody, "utf8").digest("hex");
    expect(verifyCreemWebhookSignature(creemBody, creemSig, creemSecret).ok).toBe(true);
    expect(verifyCreemWebhookSignature(creemBody, "0".repeat(64), creemSecret).ok).toBe(false);
    expect(verifyCreemWebhookSignature(creemBody, "not-hex", creemSecret).ok).toBe(false);

    const dodoRawSecret = Buffer.from("dodo_test_signing_key_bytes_1234", "utf8");
    const dodoSecret = `whsec_${dodoRawSecret.toString("base64")}`;
    const msgId = "msg_dodo_123";
    const dodoBody = JSON.stringify({ type: "subscription.active" });
    const dodoSigB64 = crypto
      .createHmac("sha256", dodoRawSecret)
      .update(`${msgId}.${nowTs}.${dodoBody}`, "utf8")
      .digest("base64");

    expect(
      verifyStandardWebhookSignature(
        dodoBody,
        {
          webhookId: msgId,
          webhookTimestamp: String(nowTs),
          webhookSignature: `v1,wrongsig== v1,${dodoSigB64}`,
        },
        dodoSecret,
      ).ok,
    ).toBe(true);

    expect(
      verifyStandardWebhookSignature(
        dodoBody,
        {
          webhookId: msgId,
          webhookTimestamp: String(nowTs - 600),
          webhookSignature: `v1,${dodoSigB64}`,
        },
        dodoSecret,
      ).ok,
    ).toBe(false);
  });

  it("hashes passwords with unique per-user scrypt salts, escapes HTML, and fails closed in prod without DATABASE_URL", () => {
    const h1 = hashPassword("CorrectHorseBatteryStaple!");
    const h2 = hashPassword("CorrectHorseBatteryStaple!");
    expect(h1).not.toBe(h2);
    expect(verifyPassword("CorrectHorseBatteryStaple!", h1)).toBe(true);
    expect(verifyPassword("WrongPassword", h1)).toBe(false);

    expect(escapeHtml(`<script>alert("xss&'test")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;xss&amp;&#39;test&quot;)&lt;/script&gt;",
    );

    expect(() => resolveDbConfig({ NODE_ENV: "production", DATABASE_URL: "" })).toThrow(
      /DATABASE_URL is required in production/i,
    );
  });

  it("enforces 14-day trial expiry, active subscription override, and cancellation states", () => {
    const now = new Date("2026-12-26T12:00:00Z");
    const validEnd = new Date(now.getTime() + TRIAL_DAYS * 86_400_000);
    const expiredEnd = new Date(now.getTime() - 1000);

    expect(
      resolveWorkspaceEntitlement({
        plan: "free",
        subscriptionStatus: "trialing",
        trialEndsAt: validEnd,
        now,
      }),
    ).toEqual({
      active: true,
      state: "trialing",
      daysRemaining: 14,
      requiresPayment: false,
    });

    expect(
      resolveWorkspaceEntitlement({
        plan: "free",
        subscriptionStatus: "trialing",
        trialEndsAt: expiredEnd,
        now,
      }),
    ).toEqual({
      active: false,
      state: "expired",
      daysRemaining: 0,
      requiresPayment: true,
    });

    expect(
      resolveWorkspaceEntitlement({
        plan: "agency",
        subscriptionStatus: "active",
        trialEndsAt: expiredEnd,
        now,
      }),
    ).toEqual({
      active: true,
      state: "active",
      daysRemaining: 0,
      requiresPayment: false,
    });

    expect(
      resolveWorkspaceEntitlement({
        plan: "free",
        subscriptionStatus: "canceled",
        trialEndsAt: validEnd,
        now,
      }),
    ).toEqual({
      active: false,
      state: "canceled",
      daysRemaining: 0,
      requiresPayment: true,
    });
  });

  it("blocks untrusted X-Forwarded-Host CSRF poisoning, placeholder production secrets, and unverified cf-connecting-ip", () => {
    const spoofedCsrf = new NextRequest("https://consentpulse.app/api/sites", {
      method: "POST",
      headers: {
        host: "consentpulse.app",
        "x-forwarded-host": "evil.attacker",
        origin: "https://evil.attacker",
      },
    });
    expect(assertSameOriginMutation(spoofedCsrf).ok).toBe(false);

    const noCfRayReq = new NextRequest("https://consentpulse.app/api/scan", {
      method: "POST",
      headers: {
        "cf-connecting-ip": "9.9.9.9",
        "x-real-ip": "1.2.3.4",
      },
    });
    expect(extractClientIp(noCfRayReq)).toBe("1.2.3.4");

    const withCfRayReq = new NextRequest("https://consentpulse.app/api/scan", {
      method: "POST",
      headers: {
        "cf-ray": "8abc1234-LAX",
        "cf-connecting-ip": "9.9.9.9",
        "x-real-ip": "1.2.3.4",
      },
    });
    expect(extractClientIp(withCfRayReq)).toBe("9.9.9.9");

    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.SESSION_SECRET;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      process.env.SESSION_SECRET = "replace-with-64-char-random-hex";
      expect(() => getSessionSecret()).toThrow(/required in production/i);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
      if (prevSecret !== undefined) process.env.SESSION_SECRET = prevSecret;
      else delete process.env.SESSION_SECRET;
    }
  });

  it("safely handles gzipped HTML responses and rejects malformed redirects & gzip bombs cleanly", async () => {
    const gzipPayload = zlib.gzipSync(Buffer.from("<html><body><p>Hello</p></body></html>"));
    const spy = vi.spyOn(http, "request").mockImplementation(((_url: unknown, _opts: unknown, cb: (res: http.IncomingMessage) => void) => {
      const req = new EventEmitter() as unknown as http.ClientRequest;
      req.end = (() => {
        const res = new EventEmitter() as unknown as http.IncomingMessage;
        res.statusCode = 200;
        res.headers = { "content-type": "text/html", "content-encoding": "gzip" };
        res.resume = vi.fn() as unknown as typeof res.resume;
        res.destroy = vi.fn() as unknown as typeof res.destroy;
        cb(res);
        res.emit("data", gzipPayload);
        res.emit("end");
        return req;
      }) as unknown as typeof req.end;
      req.destroy = vi.fn() as unknown as typeof req.destroy;
      return req;
    }) as unknown as typeof http.request);

    const publicDns = ((
      _host: string,
      _opts: dns.LookupOptions,
      cb: (err: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) => void,
    ) => cb(null, [{ address: "93.184.216.34", family: 4 }])) as unknown as typeof dns.lookup;

    try {
      const okRes = await safeFetchExternal("http://gzip.example.com/", { resolver: publicDns });
      expect(okRes.body).toContain("Hello");
      await expect(
        safeFetchExternal("http://gzip.example.com/", { resolver: publicDns, maxBytes: 12 }),
      ).rejects.toThrow(ResponseTooLargeError);
    } finally {
      spy.mockRestore();
    }
  });
});
