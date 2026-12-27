import type { AuditFinding } from "@/db/schema";
import { extractHtmlSignals, type ExtractedScriptTag } from "./html-extract";
import { safeFetchExternal, type SafeFetchOptions } from "./ssrf";

export interface ScriptTraceItem {
  order: number;
  label: string;
  status: "pass" | "warn" | "critical";
}

export interface ConsentAuditResult {
  targetUrl: string;
  hostname: string;
  httpStatus: number;
  score: number;
  verdict: "pass" | "warn" | "critical";
  consentModeV2Present: boolean;
  consentOrderValid: boolean;
  hasAdStorage: boolean;
  hasAnalyticsStorage: boolean;
  hasAdUserData: boolean;
  hasAdPersonalization: boolean;
  hasWaitForUpdate: boolean;
  cmpDetected: string;
  preConsentTrackers: string[];
  gpcSupported: boolean;
  privacyPolicyUrl: string | null;
  insecureCookiesCount: number;
  findings: AuditFinding[];
  scriptTrace?: ScriptTraceItem[];
  remediationSnippet: string;
}

interface TrackerSignature {
  name: string;
  pattern: RegExp;
}

const CMP_SIGNATURES: TrackerSignature[] = [
  { name: "Cookiebot", pattern: /consent\.cookiebot\.com|cookiebot\.com\/uc\.js|CookieConsent/i },
  { name: "OneTrust", pattern: /cdn\.cookielaw\.org|optanon|OneTrust/i },
  { name: "CookieYes", pattern: /cdn-cookieyes\.com|cookieyes\.com/i },
  { name: "Complianz", pattern: /complianz-gdpr|cmplz_cookie_data|cmplz-/i },
  { name: "Usercentrics", pattern: /app\.usercentrics\.eu|usercentrics\.eu\/browser-ui/i },
  { name: "Termly", pattern: /app\.termly\.io/i },
  { name: "Osano", pattern: /cmp\.osano\.com/i },
  { name: "Iubenda", pattern: /cdn\.iubenda\.com/i },
  { name: "Didomi", pattern: /sdk\.privacy-center\.org|didomi/i },
  { name: "Shopify Privacy", pattern: /Shopify\.customerPrivacy|shopify-privacy-banner/i },
  { name: "ConsentPulse WP Guard", pattern: /consentpulse-wp-guard/i },
];

const TRACKER_SIGNATURES: TrackerSignature[] = [
  { name: "Google Tag Manager (gtm.js)", pattern: /googletagmanager\.com\/gtm\.js/i },
  { name: "Google Analytics / Ads (gtag.js)", pattern: /googletagmanager\.com\/gtag\/js|google-analytics\.com\/analytics\.js/i },
  { name: "Meta Pixel (fbevents.js)", pattern: /connect\.facebook\.net\/[^"'\s]*fbevents\.js|fbq\(\s*['"]init['"]/i },
  { name: "TikTok Pixel", pattern: /analytics\.tiktok\.com\/i18n\/pixel/i },
  { name: "LinkedIn Insight Tag", pattern: /snap\.licdn\.com\/li\.lms-analytics/i },
  { name: "Hotjar", pattern: /static\.hotjar\.com/i },
  { name: "Microsoft Clarity", pattern: /clarity\.ms\/tag/i },
  { name: "HubSpot Tracking", pattern: /js\.hs-scripts\.com|js\.hs-analytics\.net/i },
  { name: "Klaviyo", pattern: /static\.klaviyo\.com\/onsite/i },
  { name: "DoubleClick / Google Ads Remarketing", pattern: /googleadservices\.com\/pagead|doubleclick\.net/i },
];

const NON_EXECUTABLE_SCRIPT_TYPES = new Set([
  "application/ld+json",
  "application/json",
  "importmap",
  "speculationrules",
  "text/template",
  "text/html",
]);

function isExecutableScript(entry: ExtractedScriptTag): boolean {
  if (!entry.type) return true;
  if (NON_EXECUTABLE_SCRIPT_TYPES.has(entry.type)) return false;
  if (entry.type === "text/plain") return false;
  return (
    entry.type === "text/javascript" ||
    entry.type === "application/javascript" ||
    entry.type === "module"
  );
}

function isCmpGatedScript(entry: ExtractedScriptTag): boolean {
  if (entry.type === "text/plain") {
    return (
      entry.consentAttr.length > 0 ||
      /optanon-category|cmplz-|cookieyes|cookieconsent|termly|didomi/i.test(
        `${entry.className} ${entry.text}`,
      )
    );
  }
  return entry.consentAttr.length > 0 && entry.type !== "text/javascript";
}

export function analyzeHtmlConsent(
  html: string,
  targetUrl: string,
  setCookieHeaders: string[] = [],
  gpcSupported = false,
): ConsentAuditResult {
  const parsedUrl = new URL(targetUrl);
  const hostname = parsedUrl.hostname.toLowerCase();
  const signals = extractHtmlSignals(html);

  // Detect CMP across full document + script URLs
  let cmpDetected = "None Detected";
  const fullCorpus = html;
  for (const sig of CMP_SIGNATURES) {
    if (sig.pattern.test(fullCorpus)) {
      cmpDetected = sig.name;
      break;
    }
  }

  let consentDefaultIndex = -1;
  let consentBlockText = "";
  let firstGoogleTagIndex = -1;
  const scriptTrace: ScriptTraceItem[] = [];

  for (const entry of signals.scripts) {
    if (!isExecutableScript(entry)) continue;

    const combined = `${entry.src}\n${entry.text}`;
    const isConsentDefault =
      /gtag\(\s*['"]consent['"]\s*,\s*['"]default['"]/i.test(entry.text) ||
      /dataLayer\.push\(\s*\[?\s*['"]consent['"]\s*,\s*['"]default['"]/i.test(entry.text);

    if (isConsentDefault) {
      if (consentDefaultIndex === -1) {
        consentDefaultIndex = entry.index;
        consentBlockText = entry.text;
      }
      if (scriptTrace.length < 6) {
        scriptTrace.push({
          order: scriptTrace.length + 1,
          label: "gtag('consent', 'default') initialized",
          status: firstGoogleTagIndex === -1 ? "pass" : "critical",
        });
      }
    }

    const isGoogleTag = /googletagmanager\.com\/(gtag\/js|gtm\.js)|google-analytics\.com\/analytics\.js/i.test(combined);
    if (isGoogleTag) {
      if (firstGoogleTagIndex === -1) {
        firstGoogleTagIndex = entry.index;
      }
      if (scriptTrace.length < 6) {
        scriptTrace.push({
          order: scriptTrace.length + 1,
          label: /gtm\.js/i.test(combined) ? "Google Tag Manager (gtm.js)" : "Google Tag (gtag.js / analytics.js)",
          status: consentDefaultIndex !== -1 && consentDefaultIndex < entry.index ? "pass" : "critical",
        });
      }
    }
  }

  // Fallback inspection only across executable scripts (never JSON-LD)
  const executableCorpus = signals.scripts
    .filter(isExecutableScript)
    .map((s) => `${s.src}\n${s.text}`)
    .join("\n");

  const consentCorpus = consentBlockText || executableCorpus || fullCorpus;
  const consentModeDefaultPresent =
    consentDefaultIndex !== -1 || /consent['"]?\s*,\s*['"]?default/i.test(executableCorpus);
  const hasAdStorage = /\bad_storage\b/i.test(consentCorpus);
  const hasAnalyticsStorage = /\banalytics_storage\b/i.test(consentCorpus);
  const hasAdUserData = /\bad_user_data\b/i.test(consentCorpus);
  const hasAdPersonalization = /\bad_personalization\b/i.test(consentCorpus);
  const hasWaitForUpdate = /\bwait_for_update\b/i.test(consentCorpus);

  const consentModeV2Present =
    consentModeDefaultPresent && hasAdStorage && hasAnalyticsStorage && hasAdUserData && hasAdPersonalization;

  const consentOrderValid =
    consentDefaultIndex !== -1 && (firstGoogleTagIndex === -1 || consentDefaultIndex < firstGoogleTagIndex);

  // Detect active executable trackers in initial HTML while respecting CMP type="text/plain" blocking
  const detectedTrackers: string[] = [];
  const preConsentTrackers: string[] = [];

  for (const entry of signals.scripts) {
    if (isCmpGatedScript(entry) || !isExecutableScript(entry)) continue;
    const combined = `${entry.src}\n${entry.text}`;
    for (const tracker of TRACKER_SIGNATURES) {
      if (!tracker.pattern.test(combined)) continue;
      if (!detectedTrackers.includes(tracker.name)) {
        detectedTrackers.push(tracker.name);
      }
      const isGoogle = tracker.name.startsWith("Google");
      if (isGoogle) {
        if (!consentOrderValid && !preConsentTrackers.includes(tracker.name)) {
          preConsentTrackers.push(tracker.name);
        }
      } else if (!preConsentTrackers.includes(tracker.name)) {
        if (scriptTrace.length < 6) {
          scriptTrace.push({
            order: scriptTrace.length + 1,
            label: `${tracker.name} executes pre-consent`,
            status: "critical",
          });
        }
        preConsentTrackers.push(tracker.name);
      }
    }
  }

  // Privacy / Cookie Policy links
  let privacyPolicyUrl: string | null = null;
  for (const anchor of signals.anchors) {
    if (privacyPolicyUrl) break;
    const label = anchor.text.toLowerCase();
    if (/privacy|cookie-policy|cookies|datenschutz/i.test(anchor.href) || /privacy|cookie policy|datenschutz/i.test(label)) {
      try {
        const resolved = new URL(anchor.href, parsedUrl);
        if (resolved.protocol === "http:" || resolved.protocol === "https:") {
          privacyPolicyUrl = resolved.toString();
        }
      } catch {
        // ignore malformed anchor href
      }
    }
  }

  // Analyze Set-Cookie headers set before any user consent
  let insecureCookiesCount = 0;
  let preConsentTrackingCookies = 0;
  for (const cookie of setCookieHeaders) {
    const lower = cookie.toLowerCase();
    if (!lower.includes("secure") || !lower.includes("samesite")) {
      insecureCookiesCount++;
    }
    if (/^(_ga|_gid|_fbp|_fbc|_gcl_|_ttp|hubspotutk|ajs_)/i.test(cookie.trim())) {
      preConsentTrackingCookies++;
    }
  }

  // Score calculation (100 base with calibrated deductions)
  let score = 100;
  const findings: AuditFinding[] = [];

  if (!consentModeDefaultPresent) {
    score -= 32;
    findings.push({
      id: "cmv2-missing-default",
      severity: "critical",
      category: "consent_mode_v2",
      title: "Missing gtag('consent', 'default') initialization",
      detail:
        "No Google Consent Mode default command was found in initial HTML. Google Ads cannot perform EEA/UK conversion modeling or remarketing safely under June 2026 enforcement.",
      remediation:
        "Insert the Consent Mode v2 default snippet as the very first script in <head> before gtm.js or gtag.js.",
    });
  } else {
    findings.push({
      id: "cmv2-default-present",
      severity: "pass",
      category: "consent_mode_v2",
      title: "Consent default command detected",
      detail: "Page initializes a gtag/dataLayer consent default state in HTML.",
      remediation: "Keep this block pinned at the top of <head>.",
    });
  }

  if (!hasAdUserData || !hasAdPersonalization) {
    score -= 22;
    findings.push({
      id: "cmv2-missing-v2-params",
      severity: "critical",
      category: "consent_mode_v2",
      title: "Incomplete Consent Mode v2 signals (ad_user_data / ad_personalization)",
      detail: `Missing keys: ${[!hasAdUserData && "ad_user_data", !hasAdPersonalization && "ad_personalization"]
        .filter(Boolean)
        .join(", ")}. Legacy v1 consent fails Google Ads audience and conversion verification.`,
      remediation: "Add 'ad_user_data': 'denied' and 'ad_personalization': 'denied' to your default block.",
    });
  } else {
    findings.push({
      id: "cmv2-all-4-keys",
      severity: "pass",
      category: "consent_mode_v2",
      title: "All 4 Consent Mode v2 parameters present",
      detail: "Detected ad_storage, analytics_storage, ad_user_data, and ad_personalization.",
      remediation: "Verify regional updates fire properly when visitors click Accept or Reject.",
    });
  }

  const hasGoogleTag = detectedTrackers.some((t) => t.startsWith("Google"));
  if (hasGoogleTag && !consentOrderValid) {
    score -= 20;
    findings.push({
      id: "script-order-race",
      severity: "critical",
      category: "script_order",
      title: "Google Tag loads before Consent Mode default (race condition)",
      detail:
        "gtag.js or gtm.js appears earlier in the DOM than gtag('consent','default'), causing unconsented initial beacons and broken Smart Bidding signals.",
      remediation: "Move gtag('consent','default') above all Google Tag Manager and gtag.js <script> tags.",
    });
  } else if (hasGoogleTag) {
    findings.push({
      id: "script-order-ok",
      severity: "pass",
      category: "script_order",
      title: "Consent initialization precedes Google Tag execution",
      detail: "Consent defaults execute before gtm.js / gtag.js loads.",
      remediation: "Maintain script ordering across WordPress/theme updates.",
    });
  }

  if (consentModeDefaultPresent && !hasWaitForUpdate) {
    score -= 6;
    findings.push({
      id: "wait-for-update-missing",
      severity: "warn",
      category: "script_order",
      title: "Missing wait_for_update async CMP grace window",
      detail:
        "Without wait_for_update: 500, tags may emit denied pings before an async cookie banner finishes reading returning-visitor preferences.",
      remediation: "Add 'wait_for_update': 500 inside your gtag('consent','default', {...}) payload.",
    });
  }

  if (preConsentTrackers.length > 0) {
    score -= Math.min(24, preConsentTrackers.length * 8);
    findings.push({
      id: "pre-consent-leaks",
      severity: "critical",
      category: "pre_consent_leak",
      title: `${preConsentTrackers.length} tracker(s) active before explicit consent`,
      detail: `Detected un-gated loading of: ${preConsentTrackers.join(", ")}.`,
      remediation:
        "Gate third-party pixels behind GTM Consent Checks or delay script execution until consent is granted.",
    });
  }

  if (cmpDetected === "None Detected") {
    score -= 10;
    findings.push({
      id: "cmp-missing",
      severity: "warn",
      category: "cmp",
      title: "No standard CMP banner detected",
      detail:
        "No recognized Consent Management Platform script (Cookiebot, CookieYes, Complianz, OneTrust, etc.) was detected.",
      remediation: "Deploy a lightweight Consent Mode v2 banner without per-subpage fee traps.",
    });
  } else {
    findings.push({
      id: "cmp-detected",
      severity: cmpDetected === "Cookiebot" || cmpDetected === "OneTrust" ? "warn" : "pass",
      category: "cmp",
      title: `CMP detected: ${cmpDetected}`,
      detail:
        cmpDetected === "Cookiebot"
          ? "Cookiebot charges $43–$120/mo per domain based on subpage counts with automatic tier upgrades."
          : cmpDetected === "OneTrust"
            ? "OneTrust enterprise scripts frequently add script weight and cost $10k+/yr."
            : `${cmpDetected} banner signals detected.`,
      remediation:
        cmpDetected === "Cookiebot" || cmpDetected === "OneTrust"
          ? "Keep monitoring consent drift independently on a flat-rate multi-domain plan."
          : "Verify CMP triggers gtag('consent','update') on user selection.",
    });
  }

  if (!privacyPolicyUrl) {
    score -= 8;
    findings.push({
      id: "privacy-link-missing",
      severity: "warn",
      category: "privacy_gpc",
      title: "No clear Privacy or Cookie Policy link detected",
      detail: "Could not locate a footer or navigation link pointing to a Privacy or Cookie Policy.",
      remediation: "Expose an accessible Privacy & Cookie Policy link on every landing page.",
    });
  }

  if (!gpcSupported) {
    score -= 4;
    findings.push({
      id: "gpc-missing",
      severity: "warn",
      category: "privacy_gpc",
      title: "Missing /.well-known/gpc.json Global Privacy Control support",
      detail: "CCPA/CPRA and Colorado privacy laws recognize browser Global Privacy Control opt-out signals.",
      remediation: "Publish /.well-known/gpc.json with {\"gpc\": true, \"lastUpdate\": \"2026-01-01\"}.",
    });
  } else {
    findings.push({
      id: "gpc-ok",
      severity: "pass",
      category: "privacy_gpc",
      title: "Global Privacy Control (/.well-known/gpc.json) active",
      detail: "Site declares machine-readable GPC opt-out compliance.",
      remediation: "Ensure Sec-GPC: 1 headers suppress non-essential ad pixels.",
    });
  }

  if (insecureCookiesCount > 0 || preConsentTrackingCookies > 0) {
    score -= Math.min(12, insecureCookiesCount * 3 + preConsentTrackingCookies * 5);
    findings.push({
      id: "cookie-headers",
      severity: "warn",
      category: "cookies",
      title: "Initial Set-Cookie hygiene warnings",
      detail: `${insecureCookiesCount} initial response cookie(s) missing Secure/SameSite flags; ${preConsentTrackingCookies} tracking cookie(s) set pre-consent.`,
      remediation: "Set Secure; SameSite=Lax on session cookies and suppress tracking cookies until consent.",
    });
  }

  const finalScore = Math.max(0, Math.min(100, score));
  const verdict: "pass" | "warn" | "critical" =
    finalScore >= 80 ? "pass" : finalScore >= 50 ? "warn" : "critical";

  const remediationSnippet = `<!-- Place at the VERY TOP of <head> before gtm.js / gtag.js for ${hostname} -->
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('consent', 'default', {
    'ad_storage': 'denied',
    'analytics_storage': 'denied',
    'ad_user_data': 'denied',
    'ad_personalization': 'denied',
    'wait_for_update': 500
  });
</script>`;

  return {
    targetUrl,
    hostname,
    httpStatus: 200,
    score: finalScore,
    verdict,
    consentModeV2Present,
    consentOrderValid,
    hasAdStorage,
    hasAnalyticsStorage,
    hasAdUserData,
    hasAdPersonalization,
    hasWaitForUpdate,
    cmpDetected,
    preConsentTrackers,
    gpcSupported,
    privacyPolicyUrl,
    insecureCookiesCount,
    findings,
    scriptTrace,
    remediationSnippet,
  };
}

export async function runLiveConsentScan(
  rawUrl: string,
  fetchOptions: SafeFetchOptions = {},
): Promise<ConsentAuditResult> {
  const pageRes = await safeFetchExternal(rawUrl, {
    timeoutMs: fetchOptions.timeoutMs ?? 6000,
    maxBytes: fetchOptions.maxBytes ?? 1_500_000,
    allowedContentTypes: ["text/html", "application/xhtml+xml"],
    resolver: fetchOptions.resolver,
  });

  const finalParsed = new URL(pageRes.finalUrl);
  let gpcSupported = false;

  try {
    const gpcRes = await safeFetchExternal(`${finalParsed.origin}/.well-known/gpc.json`, {
      timeoutMs: 2000,
      maxBytes: 16_384,
      maxRedirects: 1,
      allowedContentTypes: ["application/json", "text/plain"],
      resolver: fetchOptions.resolver,
    });
    if (gpcRes.statusCode === 200) {
      const parsedJson = JSON.parse(gpcRes.body) as { gpc?: unknown };
      gpcSupported = parsedJson?.gpc === true;
    }
  } catch {
    gpcSupported = false;
  }

  const rawCookies = pageRes.headers["set-cookie"];
  const cookieList = Array.isArray(rawCookies)
    ? rawCookies
    : typeof rawCookies === "string"
      ? [rawCookies]
      : [];

  const result = analyzeHtmlConsent(pageRes.body, pageRes.finalUrl, cookieList, gpcSupported);
  result.httpStatus = pageRes.statusCode;
  return result;
}
