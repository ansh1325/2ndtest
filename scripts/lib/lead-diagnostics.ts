import { extractHtmlSignals } from "../../src/lib/html-extract";
import { analyzeHtmlConsent, type ConsentAuditResult } from "../../src/lib/scanner";

export interface LeadDiagnosticSummary {
  companyName: string;
  hasTrackingScripts: boolean;
  detectedTrackers: string[];
  audit: ConsentAuditResult;
  effectiveScore: number;
  effectiveVerdict: "pass" | "warn" | "critical";
  topDiagnosticHook: string;
}

const GENERIC_SITE_WORDS =
  /^(home|homepage|welcome|index|docs|documentation|guide|guides|getting started|introduction|overview|api reference|pricing|about|contact|blog|login|sign in|register|untitled|just a moment|404|error|github|npm|packagist|wordpress)$/i;

const HOST_PREFIX_NOISE = /^(www|docs|doc|developer|developers|dev|app|apps|api|plugins|blog|support|help|portal|status)\./i;

const EXTRA_TRACKER_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: "Google Tag Manager (gtm.js)", pattern: /googletagmanager\.com\/gtm\.js/i },
  { name: "Google Analytics / Ads (gtag.js)", pattern: /googletagmanager\.com\/gtag\/js|google-analytics\.com\/analytics\.js/i },
  { name: "Meta Pixel (fbevents.js)", pattern: /connect\.facebook\.net\/[^"'\s]*fbevents\.js|fbq\(\s*['"]init['"]/i },
  { name: "TikTok Pixel", pattern: /analytics\.tiktok\.com\/i18n\/pixel/i },
  { name: "LinkedIn Insight Tag", pattern: /snap\.licdn\.com\/li\.lms-analytics/i },
  { name: "Hotjar", pattern: /static\.hotjar\.com/i },
  { name: "Microsoft Clarity", pattern: /clarity\.ms\/tag/i },
  { name: "HubSpot Tracking", pattern: /js\.hs-scripts\.com|js\.hs-analytics\.net/i },
  { name: "Klaviyo", pattern: /static\.klaviyo\.com\/onsite/i },
  { name: "DoubleClick / Google Ads", pattern: /googleadservices\.com\/pagead|doubleclick\.net/i },
  { name: "Segment Analytics", pattern: /cdn\.segment\.com\/analytics\.js/i },
  { name: "PostHog Analytics", pattern: /app\.posthog\.com|us\.i\.posthog\.com|eu\.i\.posthog\.com/i },
  { name: "Mixpanel", pattern: /cdn\.mxpnl\.com|api-js\.mixpanel\.com/i },
  { name: "Matomo", pattern: /matomo\.js|piwik\.js/i },
];

export function domainToBrandName(domain: string): string {
  const clean = domain.trim().toLowerCase().replace(HOST_PREFIX_NOISE, "").replace(/^www\./, "");
  const root = clean.split(".")[0] || domain;
  return root
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function cleanBrandCandidate(raw: string): string | null {
  const normalized = raw.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized || normalized.length < 2 || normalized.length > 55) return null;
  if (/https?:\/\/|@/i.test(normalized)) return null;
  if (GENERIC_SITE_WORDS.test(normalized)) return null;
  if (/^(welcome to|built with|powered by|redirecting|cloudflare)/i.test(normalized)) return null;
  if (normalized.split(/\s+/).length > 5) return null;
  return normalized;
}

/**
 * Derives a clean brand name directly from live HTML (`og:site_name` -> cleaned `<title>` -> domain root),
 * never falling back to external npm/Packagist/GitHub author usernames.
 */
export function extractBrandNameFromHtml(html: string, domain: string): string {
  const signals = extractHtmlSignals(html);
  const rootDomain = domain.trim().toLowerCase().replace(HOST_PREFIX_NOISE, "").replace(/^www\./, "");
  const domainStem = (rootDomain.split(".")[0] || "").replace(/[^a-z0-9]/gi, "").toLowerCase();

  const findMeta = (kind: "property" | "name", value: string) =>
    signals.metas.find((m) => m[kind] === value)?.content ?? "";

  const metaCandidates = [
    findMeta("property", "og:site_name"),
    findMeta("name", "og:site_name"),
    findMeta("name", "application-name"),
    findMeta("name", "apple-mobile-web-app-title"),
  ];

  for (const raw of metaCandidates) {
    const firstPart = raw.split(/\s+(?:\||—|–|::|·)\s+/)[0] ?? raw;
    const cleaned = cleanBrandCandidate(firstPart);
    if (cleaned) return cleaned;
  }

  const rawTitle = signals.title.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  if (rawTitle) {
    const segments = rawTitle
      .split(/\s+(?:\||—|–|::|·|»)\s+|\s+-\s+|:\s+/)
      .map((s) => cleanBrandCandidate(s))
      .filter((s): s is string => s !== null);

    if (segments.length > 0) {
      const domainMatch = segments.find((seg) =>
        domainStem.length >= 3 && seg.replace(/[^a-z0-9]/gi, "").toLowerCase().includes(domainStem),
      );
      if (domainMatch && domainMatch.length <= 40) {
        return domainMatch;
      }

      const conciseSegments = [...segments].sort((a, b) => a.length - b.length);
      if (conciseSegments[0] && conciseSegments[0].length <= 32) {
        return conciseSegments[0];
      }
      return segments[0];
    }
  }

  return domainToBrandName(domain);
}

/**
 * Summarizes live HTML consent & tracker findings accurately:
 * never flags "0/100" or broken Consent Mode on sites that load no GTM/Google Ads/analytics tags.
 */
export function summarizeLeadDiagnostic(
  html: string,
  finalUrl: string,
  gpcSupported = false,
): LeadDiagnosticSummary {
  const parsed = new URL(finalUrl);
  const domain = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const companyName = extractBrandNameFromHtml(html, domain);
  const audit = analyzeHtmlConsent(html, finalUrl, [], gpcSupported);

  const detectedTrackers: string[] = [];
  for (const sig of EXTRA_TRACKER_PATTERNS) {
    if (sig.pattern.test(html) && !detectedTrackers.includes(sig.name)) {
      detectedTrackers.push(sig.name);
    }
  }

  const hasGoogleTag = detectedTrackers.some((t) => t.startsWith("Google") || t.startsWith("DoubleClick"));
  const hasAnyCmp = audit.cmpDetected !== "None Detected";
  const hasTrackingScripts =
    hasGoogleTag ||
    detectedTrackers.length > 0 ||
    hasAnyCmp ||
    audit.consentModeV2Present;

  let effectiveScore = audit.score;
  let effectiveVerdict = audit.verdict;
  let topDiagnosticHook: string;

  if (!hasTrackingScripts) {
    // Truthful score & hook when NO GTM, Google Ads, CMP, or analytics pixels load in initial HTML
    let staticScore = 76;
    if (audit.privacyPolicyUrl) staticScore += 10;
    if (gpcSupported) staticScore += 10;
    if (audit.insecureCookiesCount === 0) staticScore += 4;
    effectiveScore = Math.min(100, staticScore);
    effectiveVerdict = effectiveScore >= 80 ? "pass" : "warn";

    const notes: string[] = ["No GTM/Google Ads or analytics tags found in initial HTML"];
    notes.push(audit.privacyPolicyUrl ? "Privacy link detected" : "no clear Privacy Policy link found");
    notes.push(gpcSupported ? "/.well-known/gpc.json active" : "no /.well-known/gpc.json endpoint");
    topDiagnosticHook = notes.join("; ");
  } else if (audit.cmpDetected === "Cookiebot" || audit.cmpDetected === "OneTrust") {
    topDiagnosticHook = `Runs ${audit.cmpDetected} (${audit.consentModeV2Present ? "Consent Mode v2 present" : "missing Consent Mode v2 keys"}, Score ${audit.score}/100)`;
  } else if (hasGoogleTag && audit.consentModeV2Present && !audit.consentOrderValid) {
    topDiagnosticHook = `${detectedTrackers.filter((t) => t.startsWith("Google")).join(", ")} loads above gtag('consent','default') (Score ${audit.score}/100)`;
  } else if (hasGoogleTag && !audit.consentModeV2Present) {
    const tagSummary = detectedTrackers.slice(0, 2).join(" & ");
    topDiagnosticHook = `Loads ${tagSummary} without Consent Mode v2 (ad_user_data / ad_personalization missing; Score ${audit.score}/100)`;
  } else if (audit.preConsentTrackers.length > 0) {
    topDiagnosticHook = `Fires ${audit.preConsentTrackers.slice(0, 2).join(" & ")} before explicit consent (Score ${audit.score}/100)`;
  } else if (hasAnyCmp) {
    topDiagnosticHook = `Runs ${audit.cmpDetected}${audit.consentModeV2Present ? " with Consent Mode v2" : " without Consent Mode v2 snippet"} (Score ${audit.score}/100)`;
  } else {
    topDiagnosticHook = `Detected ${detectedTrackers.slice(0, 2).join(" & ")} with no CMP gate in HTML (Score ${audit.score}/100)`;
  }

  return {
    companyName,
    hasTrackingScripts,
    detectedTrackers,
    audit,
    effectiveScore,
    effectiveVerdict,
    topDiagnosticHook,
  };
}
