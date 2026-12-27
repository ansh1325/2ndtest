import crypto from "node:crypto";
import net from "node:net";
import type { NextRequest } from "next/server";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | undefined | null): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

export function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

const PLACEHOLDER_SECRETS = new Set([
  "replace-with-64-char-random-hex",
  "changeme",
  "change-me",
  "secret",
  "your-secret-here",
]);

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash || !/^[0-9a-f]{128}$/i.test(hexHash)) return false;
  const expected = Buffer.from(hexHash, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

// Precomputed valid salt + digest used on missing-email logins to keep response timing constant.
export const DUMMY_SCRYPT_HASH =
  "00112233445566778899aabbccddeeff:" + "a".repeat(128);

export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret && secret.length >= 16 && !PLACEHOLDER_SECRETS.has(secret.toLowerCase())) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET (non-placeholder, min 16 chars) is required in production");
  }
  return "dev-only-consentpulse-local-session-secret-change-me";
}

export function signSessionToken(rawToken: string): string {
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(rawToken, "utf8")
    .digest("hex");
  return `${rawToken}.${sig}`;
}

export function verifySignedSessionCookie(cookieValue: string | undefined | null): string | null {
  if (!cookieValue) return null;
  const dot = cookieValue.lastIndexOf(".");
  if (dot <= 0) return null;
  const rawToken = cookieValue.slice(0, dot);
  const sig = cookieValue.slice(dot + 1);
  if (!rawToken || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getSessionSecret())
    .update(rawToken, "utf8")
    .digest("hex");
  const bufA = Buffer.from(sig, "utf8");
  const bufB = Buffer.from(expected, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }
  return rawToken;
}

export function workspaceAdvisoryLockKeys(workspaceId: string): [number, number] {
  const digest = crypto.createHash("sha256").update(workspaceId, "utf8").digest();
  // Signed 32-bit integers required by pg_advisory_xact_lock(int4, int4)
  const k1 = digest.readInt32BE(0);
  const k2 = digest.readInt32BE(4);
  return [k1, k2];
}

function normalizeHostHeader(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0].trim().toLowerCase();
  if (!first) return null;
  return first;
}

function buildAllowlistedHosts(): Set<string> {
  const allowlistedHosts = new Set<string>(["localhost:3000", "127.0.0.1:3000"]);
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      allowlistedHosts.add(new URL(configured).host.toLowerCase());
    } catch {
      // handled by resolveTrustedAppOrigin
    }
  }
  const envAllowed = (process.env.ALLOWED_APP_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  for (const h of envAllowed) allowlistedHosts.add(h);

  for (const platformUrl of [
    process.env.URL,
    process.env.DEPLOY_PRIME_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
  ]) {
    if (platformUrl) {
      try {
        const normalized = platformUrl.includes("://") ? platformUrl : `https://${platformUrl}`;
        allowlistedHosts.add(new URL(normalized).host.toLowerCase());
      } catch {
        // ignore invalid platform url
      }
    }
  }
  return allowlistedHosts;
}

export function assertSameOriginMutation(req: NextRequest): { ok: true } | { ok: false; reason: string } {
  const secFetchSite = req.headers.get("sec-fetch-site")?.toLowerCase() ?? "";
  if (secFetchSite === "cross-site") {
    return { ok: false, reason: "Cross-site fetch metadata rejected" };
  }

  const hostHeader = normalizeHostHeader(req.headers.get("host"));
  const fwdHost = normalizeHostHeader(req.headers.get("x-forwarded-host"));
  const allowlistedHosts = buildAllowlistedHosts();

  // Only trust x-forwarded-host if it matches the Host header or an explicitly allowlisted deployment host.
  if (fwdHost && fwdHost !== hostHeader && !allowlistedHosts.has(fwdHost)) {
    return { ok: false, reason: "Untrusted X-Forwarded-Host header" };
  }

  const expectedHost = (fwdHost ?? hostHeader ?? req.nextUrl.host).toLowerCase();

  const originHeader = req.headers.get("origin");
  if (originHeader) {
    try {
      const parsedOrigin = new URL(originHeader);
      if (parsedOrigin.protocol !== "http:" && parsedOrigin.protocol !== "https:") {
        return { ok: false, reason: "Unsupported Origin protocol" };
      }
      if (parsedOrigin.host.toLowerCase() !== expectedHost) {
        return { ok: false, reason: "Origin host mismatch" };
      }
      return { ok: true };
    } catch {
      return { ok: false, reason: "Malformed Origin header" };
    }
  }

  const refererHeader = req.headers.get("referer");
  if (refererHeader) {
    try {
      const parsedReferer = new URL(refererHeader);
      if (parsedReferer.protocol !== "http:" && parsedReferer.protocol !== "https:") {
        return { ok: false, reason: "Unsupported Referer protocol" };
      }
      if (parsedReferer.host.toLowerCase() !== expectedHost) {
        return { ok: false, reason: "Referer host mismatch" };
      }
      return { ok: true };
    } catch {
      return { ok: false, reason: "Malformed Referer header" };
    }
  }

  const userAgent = req.headers.get("user-agent") ?? "";
  const looksLikeBrowser =
    Boolean(secFetchSite) || /\bMozilla\/|\bAppleWebKit\/|\bChrome\/|\bFirefox\/|\bSafari\//i.test(userAgent);
  if (looksLikeBrowser && secFetchSite !== "same-origin") {
    return { ok: false, reason: "Browser mutation missing Origin/Referer and not same-origin" };
  }

  return { ok: true };
}

export function resolveTrustedAppOrigin(req: NextRequest): { ok: true; origin: string } | { ok: false; reason: string } {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "http:" || url.protocol === "https:") {
        return { ok: true, origin: url.origin };
      }
    } catch {
      return { ok: false, reason: "Invalid NEXT_PUBLIC_APP_URL configuration" };
    }
  }

  const allowlistedHosts = buildAllowlistedHosts();
  const forwardedHost = normalizeHostHeader(req.headers.get("x-forwarded-host"));
  const hostHeader = normalizeHostHeader(req.headers.get("host"));
  const candidateHost = forwardedHost ?? hostHeader;

  if (!candidateHost || !allowlistedHosts.has(candidateHost)) {
    return { ok: false, reason: "Untrusted Host header for checkout redirect" };
  }

  const protoHeader = req.headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase();
  const isLocal = candidateHost.startsWith("localhost:") || candidateHost.startsWith("127.0.0.1:");
  const proto = protoHeader === "http" || protoHeader === "https" ? protoHeader : isLocal ? "http" : "https";

  return { ok: true, origin: `${proto}://${candidateHost}` };
}

export function extractClientIp(req: NextRequest): string {
  // Only trust cf-connecting-ip when accompanied by Cloudflare cf-ray trace header.
  if (req.headers.get("cf-ray")) {
    const cfIp = req.headers.get("cf-connecting-ip")?.split(",")[0].trim();
    if (cfIp && net.isIP(cfIp) !== 0) return cfIp;
  }

  const singleHeaders = ["x-vercel-forwarded-for", "x-real-ip"];
  for (const header of singleHeaders) {
    const raw = req.headers.get(header)?.split(",")[0].trim();
    if (raw && net.isIP(raw) !== 0) {
      return raw;
    }
  }

  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0].trim();
    if (first && net.isIP(first) !== 0) {
      return first;
    }
  }

  return "unknown";
}

export async function readBoundedTextBody(
  req: NextRequest,
  maxBytes = 512 * 1024,
): Promise<{ ok: true; text: string } | { ok: false; status: 413; error: string }> {
  const lenHeader = Number.parseInt(req.headers.get("content-length") || "", 10);
  if (Number.isFinite(lenHeader) && lenHeader > maxBytes) {
    return { ok: false, status: 413, error: "Webhook payload too large" };
  }
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.byteLength > maxBytes) {
    return { ok: false, status: 413, error: "Webhook payload too large" };
  }
  return { ok: true, text: buf.toString("utf8") };
}

export function verifyStripeWebhookSignature(
  payload: string,
  signatureHeader: string | null,
  webhookSecret: string,
  toleranceSeconds = 300,
): { ok: true } | { ok: false; reason: string } {
  if (!signatureHeader) return { ok: false, reason: "Missing stripe-signature header" };

  const parts = signatureHeader.split(",").map((s) => s.trim());
  let timestampStr = "";
  const signatures: string[] = [];

  for (const part of parts) {
    const [k, v] = part.split("=");
    if (k === "t" && v) timestampStr = v;
    if (k === "v1" && v) signatures.push(v);
  }

  const timestamp = Number.parseInt(timestampStr, 10);
  if (!Number.isFinite(timestamp) || signatures.length === 0) {
    return { ok: false, reason: "Malformed stripe-signature header" };
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return { ok: false, reason: "Stripe webhook timestamp outside replay window" };
  }

  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(`${timestamp}.${payload}`, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "hex");
  const matched = signatures.some((sig) => {
    try {
      const actualBuf = Buffer.from(sig, "hex");
      return actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch {
      return false;
    }
  });

  return matched ? { ok: true } : { ok: false, reason: "Invalid Stripe HMAC signature" };
}

export function verifyCreemWebhookSignature(
  payload: string,
  signatureHeader: string | null,
  webhookSecret: string,
): { ok: true } | { ok: false; reason: string } {
  if (!signatureHeader) return { ok: false, reason: "Missing creem-signature header" };

  const normalizedHex = signatureHeader.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(normalizedHex)) {
    return { ok: false, reason: "Malformed creem-signature header" };
  }

  const expectedBuf = crypto.createHmac("sha256", webhookSecret).update(payload, "utf8").digest();
  const actualBuf = Buffer.from(normalizedHex, "hex");

  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return { ok: false, reason: "Invalid Creem HMAC signature" };
  }

  return { ok: true };
}

export function verifyStandardWebhookSignature(
  payload: string,
  headers: {
    webhookId: string | null;
    webhookTimestamp: string | null;
    webhookSignature: string | null;
  },
  webhookSecret: string,
  toleranceSeconds = 300,
): { ok: true } | { ok: false; reason: string } {
  const { webhookId, webhookTimestamp, webhookSignature } = headers;
  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    return { ok: false, reason: "Missing Standard Webhooks verification headers" };
  }

  if (!/^\d+$/.test(webhookTimestamp.trim())) {
    return { ok: false, reason: "Invalid webhook-timestamp header" };
  }

  const timestamp = Number.parseInt(webhookTimestamp.trim(), 10);
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return { ok: false, reason: "Webhook timestamp outside replay window" };
  }

  const trimmedSecret = webhookSecret.trim();
  const secretBody = trimmedSecret.startsWith("whsec_") ? trimmedSecret.slice(6) : trimmedSecret;
  const secretBytes = Buffer.from(secretBody, "base64");
  if (secretBytes.length === 0) {
    return { ok: false, reason: "Invalid Standard Webhooks secret encoding" };
  }

  const signedContent = `${webhookId.trim()}.${webhookTimestamp.trim()}.${payload}`;
  const expectedBuf = crypto.createHmac("sha256", secretBytes).update(signedContent, "utf8").digest();

  const tokens = webhookSignature.trim().split(/\s+/);
  const matched = tokens.some((token) => {
    const commaIdx = token.indexOf(",");
    if (commaIdx <= 0) return false;
    const version = token.slice(0, commaIdx);
    const encodedSig = token.slice(commaIdx + 1);
    if (version !== "v1" || !encodedSig) return false;
    try {
      const providedBuf = Buffer.from(encodedSig, "base64");
      return providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf);
    } catch {
      return false;
    }
  });

  return matched ? { ok: true } : { ok: false, reason: "Invalid Dodo Payments HMAC signature" };
}
