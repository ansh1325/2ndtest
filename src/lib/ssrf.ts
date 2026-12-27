import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";

export class SsrfBlockedError extends Error {
  readonly code: string;
  constructor(message: string, code = "SSRF_BLOCKED") {
    super(message);
    this.name = "SsrfBlockedError";
    this.code = code;
  }
}

export class UnsupportedContentTypeError extends Error {
  readonly contentType: string;
  constructor(contentType: string) {
    super(`Blocked non-HTML response content-type: ${contentType || "missing"}`);
    this.name = "UnsupportedContentTypeError";
    this.contentType = contentType;
  }
}

export class ResponseTooLargeError extends Error {
  constructor(limitBytes: number) {
    super(`Response exceeded ${limitBytes} byte limit`);
    this.name = "ResponseTooLargeError";
  }
}

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog",
  "169.254.169.254",
  "100.100.100.200",
  "fd00:ec2::254",
]);

function isBlockedHostnameSuffix(host: string): boolean {
  return (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost") ||
    host.endsWith(".arpa") ||
    host.endsWith(".localdomain")
  );
}

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map((part) => Number.parseInt(part, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    throw new SsrfBlockedError(`Invalid IPv4 address: ${ip}`);
  }
  return (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
}

function inCidr4(ipInt: number, base: string, maskBits: number): boolean {
  const baseInt = ipv4ToInt(base);
  const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isPublicIpv4(ip: string): boolean {
  if (net.isIPv4(ip) === false) return false;
  const n = ipv4ToInt(ip);
  const blocked: Array<[string, number]> = [
    ["0.0.0.0", 8],
    ["10.0.0.0", 8],
    ["100.64.0.0", 10],
    ["127.0.0.0", 8],
    ["169.254.0.0", 16],
    ["172.16.0.0", 12],
    ["192.0.0.0", 24],
    ["192.0.2.0", 24],
    ["192.168.0.0", 16],
    ["198.18.0.0", 15],
    ["198.51.100.0", 24],
    ["203.0.113.0", 24],
    ["224.0.0.0", 4],
    ["240.0.0.0", 4],
  ];
  return !blocked.some(([base, bits]) => inCidr4(n, base, bits));
}

function expandIpv6(raw: string): number[] | null {
  const zoneIndex = raw.indexOf("%");
  const ip = zoneIndex >= 0 ? raw.slice(0, zoneIndex) : raw;

  const halves = ip.split("::");
  if (halves.length > 2) return null;

  const parseGroups = (segment: string): number[] | null => {
    if (!segment) return [];
    const tokens = segment.split(":");
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.includes(".")) {
        if (i !== tokens.length - 1 || !net.isIPv4(token)) return null;
        const octets = token.split(".").map((n) => Number.parseInt(n, 10));
        out.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
      } else {
        if (!/^[0-9a-fA-F]{1,4}$/.test(token)) return null;
        out.push(Number.parseInt(token, 16));
      }
    }
    return out;
  };

  const left = parseGroups(halves[0]);
  if (!left) return null;

  if (halves.length === 1) {
    return left.length === 8 ? left : null;
  }

  const right = parseGroups(halves[1]);
  if (!right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

export function isPublicIpv6(ip: string): boolean {
  if (!net.isIPv6(ip)) return false;
  const groups = expandIpv6(ip);
  if (!groups) return false;

  const allZero = groups.every((g) => g === 0);
  if (allZero) return false; // ::
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return false; // ::1

  // IPv4-mapped (::ffff:0:0/96) or IPv4-compatible (::0:0/96)
  const isV4Mapped = groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff;
  const isV4Compat = groups.slice(0, 6).every((g) => g === 0);
  if (isV4Mapped || isV4Compat) {
    const v4 = `${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`;
    return isPublicIpv4(v4);
  }

  // NAT64 well-known prefix 64:ff9b::/96 and local-use 64:ff9b:1::/48
  if (groups[0] === 0x0064 && groups[1] === 0xff9b && groups[2] === 0 && groups[3] === 0 && groups[4] === 0 && groups[5] === 0) {
    const v4 = `${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`;
    return isPublicIpv4(v4);
  }

  // fc00::/7 Unique Local Addresses
  if ((groups[0] & 0xfe00) === 0xfc00) return false;
  // fe80::/10 Link-local & fec0::/10 Deprecated Site-local
  if ((groups[0] & 0xffc0) === 0xfe80 || (groups[0] & 0xffc0) === 0xfec0) return false;
  // ff00::/8 Multicast
  if ((groups[0] & 0xff00) === 0xff00) return false;
  // 100::/64 Discard prefix
  if (groups[0] === 0x0100 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0) return false;
  // 2001:db8::/32 Documentation
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) return false;

  return true;
}

export function isPublicIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, "");
  const kind = net.isIP(clean);
  if (kind === 4) return isPublicIpv4(clean);
  if (kind === 6) return isPublicIpv6(clean);
  return false;
}

export function normalizeAndValidateTargetUrl(rawInput: string): URL {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new SsrfBlockedError("Invalid target URL length", "INVALID_URL");
  }

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new SsrfBlockedError("Malformed target URL", "INVALID_URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new SsrfBlockedError("Only http and https protocols are permitted");
  }

  if (parsed.username || parsed.password) {
    throw new SsrfBlockedError("URLs containing credentials are not permitted");
  }

  if (parsed.port) {
    const allowedDefault =
      (parsed.protocol === "http:" && parsed.port === "80") ||
      (parsed.protocol === "https:" && parsed.port === "443");
    if (!allowedDefault) {
      throw new SsrfBlockedError(`Non-standard port blocked: ${parsed.port}`);
    }
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) {
    throw new SsrfBlockedError("Missing hostname", "INVALID_URL");
  }

  if (isBlockedHostnameSuffix(host)) {
    throw new SsrfBlockedError(`Restricted internal hostname blocked: ${host}`);
  }

  const unbracketed = host.replace(/^\[|\]$/g, "");
  if (net.isIP(unbracketed) !== 0) {
    if (!isPublicIp(unbracketed)) {
      throw new SsrfBlockedError(`Private or reserved IP literal blocked: ${unbracketed}`);
    }
  } else if (!host.includes(".")) {
    throw new SsrfBlockedError(`Single-label hostname blocked: ${host}`);
  }

  return parsed;
}

export type DnsResolverFn = typeof dns.lookup;

export function createPinnedLookup(resolver: DnsResolverFn = dns.lookup) {
  return function pinnedLookup(
    hostname: string,
    options: dns.LookupOptions | ((err: NodeJS.ErrnoException | null, address: string, family: number) => void),
    callback?: (
      err: NodeJS.ErrnoException | null,
      address: string | dns.LookupAddress[],
      family?: number,
    ) => void,
  ): void {
    const cb = (typeof options === "function" ? options : callback) as
      | ((err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void)
      | undefined;
    const opts: dns.LookupOptions = typeof options === "function" ? {} : { ...options };
    if (!cb) return;

    const cleanHost = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
    if (isBlockedHostnameSuffix(cleanHost)) {
      cb(new SsrfBlockedError(`Blocked host during DNS lookup: ${cleanHost}`) as NodeJS.ErrnoException, "", 0);
      return;
    }

    if (net.isIP(cleanHost) !== 0) {
      if (!isPublicIp(cleanHost)) {
        cb(new SsrfBlockedError(`Blocked non-public IP literal: ${cleanHost}`) as NodeJS.ErrnoException, "", 0);
        return;
      }
      const fam = net.isIPv6(cleanHost) ? 6 : 4;
      if (opts.all) {
        cb(null, [{ address: cleanHost, family: fam }]);
      } else {
        cb(null, cleanHost, fam);
      }
      return;
    }

    resolver(cleanHost, { all: true, verbatim: true }, (err, addresses) => {
      if (err) {
        cb(err, "", 0);
        return;
      }
      const list = Array.isArray(addresses) ? addresses : [];
      if (list.length === 0) {
        cb(new SsrfBlockedError(`DNS resolution returned no addresses for ${cleanHost}`) as NodeJS.ErrnoException, "", 0);
        return;
      }
      for (const entry of list) {
        if (!isPublicIp(entry.address)) {
          cb(
            new SsrfBlockedError(
              `DNS rebinding / private IP blocked for ${cleanHost}: ${entry.address}`,
            ) as NodeJS.ErrnoException,
            "",
            0,
          );
          return;
        }
      }
      if (opts.all) {
        cb(null, list);
      } else {
        cb(null, list[0].address, list[0].family);
      }
    });
  };
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  allowedContentTypes?: string[];
  resolver?: DnsResolverFn;
}

export interface SafeFetchResult {
  finalUrl: string;
  statusCode: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

function isContentTypeAllowed(headerVal: string | string[] | undefined, allowedPrefixes: string[]): boolean {
  if (allowedPrefixes.length === 0) return true;
  const raw = Array.isArray(headerVal) ? headerVal[0] : headerVal;
  if (!raw) return false;
  const normalized = raw.split(";")[0].trim().toLowerCase();
  return allowedPrefixes.some((prefix) => normalized === prefix || normalized.startsWith(prefix));
}

export async function safeFetchExternal(
  rawUrl: string,
  options: SafeFetchOptions = {},
): Promise<SafeFetchResult> {
  const timeoutMs = options.timeoutMs ?? 6000;
  const maxBytes = options.maxBytes ?? 1_500_000;
  const maxRedirects = options.maxRedirects ?? 4;
  const allowedContentTypes = options.allowedContentTypes ?? ["text/html", "application/xhtml+xml"];
  const pinnedLookup = createPinnedLookup(options.resolver ?? dns.lookup);

  let currentUrl = normalizeAndValidateTargetUrl(rawUrl);

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const result = await new Promise<
      | { kind: "redirect"; location: string }
      | { kind: "response"; res: SafeFetchResult }
    >((resolve, reject) => {
      const transport = currentUrl.protocol === "https:" ? https : http;
      let settled = false;
      const timerRef: { id?: ReturnType<typeof setTimeout> } = {};
      const cleanupTimer = () => {
        if (timerRef.id) {
          clearTimeout(timerRef.id);
          timerRef.id = undefined;
        }
      };
      const fail = (err: Error) => {
        cleanupTimer();
        if (settled) return;
        settled = true;
        reject(err);
      };

      const req = transport.request(
        currentUrl,
        {
          method: "GET",
          lookup: pinnedLookup as unknown as typeof dns.lookup,
          headers: {
            "User-Agent": "ConsentPulseAuditor/1.0 (+https://consentpulse.app)",
            Accept: allowedContentTypes.join(", ") || "*/*",
            "Accept-Encoding": "identity",
          },
          timeout: timeoutMs,
        },
        (res) => {
          const status = res.statusCode ?? 0;
          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            cleanupTimer();
            if (settled) return;
            settled = true;
            resolve({ kind: "redirect", location: res.headers.location });
            return;
          }

          if (!isContentTypeAllowed(res.headers["content-type"], allowedContentTypes)) {
            const ct = String(res.headers["content-type"] ?? "");
            res.destroy();
            req.destroy();
            fail(new UnsupportedContentTypeError(ct));
            return;
          }

          const contentLengthRaw = res.headers["content-length"];
          const contentLength = typeof contentLengthRaw === "string" ? Number.parseInt(contentLengthRaw, 10) : NaN;
          if (Number.isFinite(contentLength) && contentLength > maxBytes) {
            res.destroy();
            req.destroy();
            fail(new ResponseTooLargeError(maxBytes));
            return;
          }

          const chunks: Buffer[] = [];
          let totalBytes = 0;

          res.on("data", (chunk: Buffer) => {
            totalBytes += chunk.length;
            if (totalBytes > maxBytes) {
              res.destroy();
              req.destroy();
              fail(new ResponseTooLargeError(maxBytes));
              return;
            }
            chunks.push(chunk);
          });

          res.on("end", () => {
            cleanupTimer();
            if (settled) return;
            const rawBuf = Buffer.concat(chunks);
            const enc = String(res.headers["content-encoding"] ?? "")
              .split(",")[0]
              .trim()
              .toLowerCase();

            let decodedBody: string;
            try {
              if (enc === "gzip") {
                decodedBody = zlib.gunzipSync(rawBuf, { maxOutputLength: maxBytes }).toString("utf8");
              } else if (enc === "deflate") {
                decodedBody = zlib.inflateSync(rawBuf, { maxOutputLength: maxBytes }).toString("utf8");
              } else if (enc === "br") {
                decodedBody = zlib.brotliDecompressSync(rawBuf, { maxOutputLength: maxBytes }).toString("utf8");
              } else {
                decodedBody = rawBuf.toString("utf8");
              }
            } catch {
              settled = true;
              reject(new ResponseTooLargeError(maxBytes));
              return;
            }

            settled = true;
            resolve({
              kind: "response",
              res: {
                finalUrl: currentUrl.toString(),
                statusCode: status,
                headers: res.headers,
                body: decodedBody,
              },
            });
          });

          res.on("error", (err) => fail(err));
        },
      );

      timerRef.id = setTimeout(() => {
        req.destroy(new Error(`External request exceeded hard ${timeoutMs}ms wall-clock limit`));
      }, timeoutMs);
      timerRef.id.unref?.();

      req.on("timeout", () => {
        req.destroy(new Error(`External request timed out after ${timeoutMs}ms`));
      });
      req.on("error", (err) => fail(err));
      req.end();
    });

    if (result.kind === "response") {
      return result.res;
    }

    let nextCandidate: URL;
    try {
      nextCandidate = new URL(result.location, currentUrl);
    } catch {
      throw new SsrfBlockedError("Malformed redirect URL returned by target", "INVALID_REDIRECT");
    }
    currentUrl = normalizeAndValidateTargetUrl(nextCandidate.toString());
  }

  throw new SsrfBlockedError(`Exceeded maximum redirect hops (${maxRedirects})`, "TOO_MANY_REDIRECTS");
}
