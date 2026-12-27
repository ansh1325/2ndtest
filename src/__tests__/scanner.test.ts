import { describe, expect, it } from "vitest";
import { analyzeHtmlConsent } from "@/lib/scanner";

describe("Consent Mode v2 & Pre-Consent Leak Scanner", () => {
  it("passes cleanly when Consent Mode v2 default precedes gtm.js with GPC and privacy policy", () => {
    const html = `<!doctype html>
<html>
<head>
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
  </script>
  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-XXXX"></script>
  <script src="https://cdn-cookieyes.com/client_data/abc/script.js"></script>
</head>
<body>
  <footer><a href="/privacy-policy">Privacy Policy</a></footer>
</body>
</html>`;

    const res = analyzeHtmlConsent(html, "https://compliant.example.com", [], true);
    expect(res.score).toBe(100);
    expect(res.verdict).toBe("pass");
    expect(res.consentModeV2Present).toBe(true);
    expect(res.consentOrderValid).toBe(true);
    expect(res.hasAdUserData).toBe(true);
    expect(res.hasAdPersonalization).toBe(true);
    expect(res.cmpDetected).toBe("CookieYes");
    expect(res.preConsentTrackers).toEqual([]);
    expect(res.gpcSupported).toBe(true);
  });

  it("flags script-order race when gtm.js loads before consent default", () => {
    const html = `<!doctype html>
<html>
<head>
  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-RACE"></script>
  <script>
    gtag('consent', 'default', {
      'ad_storage': 'denied',
      'analytics_storage': 'denied',
      'ad_user_data': 'denied',
      'ad_personalization': 'denied'
    });
  </script>
</head>
<body><a href="/privacy">Privacy</a></body>
</html>`;

    const res = analyzeHtmlConsent(html, "https://race.example.com", [], false);
    expect(res.consentOrderValid).toBe(false);
    expect(res.findings.some((f) => f.id === "script-order-race")).toBe(true);
    expect(res.preConsentTrackers).toContain("Google Tag Manager (gtm.js)");
  });

  it("flags missing v2 keys, raw Meta/TikTok pre-consent pixels, Cookiebot detection, and insecure Set-Cookie", () => {
    const html = `<!doctype html>
<html>
<head>
  <script id="Cookiebot" src="https://consent.cookiebot.com/uc.js" data-cbid="123"></script>
  <script src="https://connect.facebook.net/en_US/fbevents.js"></script>
  <script src="https://analytics.tiktok.com/i18n/pixel/events.js"></script>
</head>
<body></body>
</html>`;

    const res = analyzeHtmlConsent(
      html,
      "https://leaky.example.com",
      ["_fbp=fb.1.12345; Path=/"],
      false,
    );

    expect(res.verdict).toBe("critical");
    expect(res.cmpDetected).toBe("Cookiebot");
    expect(res.consentModeV2Present).toBe(false);
    expect(res.preConsentTrackers).toEqual(
      expect.arrayContaining(["Meta Pixel (fbevents.js)", "TikTok Pixel"]),
    );
    expect(res.insecureCookiesCount).toBe(1);
    expect(res.findings.some((f) => f.id === "cmv2-missing-v2-params")).toBe(true);
  });

  it("ignores CMP-gated type=text/plain pixels and JSON-LD blocks instead of false-positive leaks", () => {
    const html = `<!doctype html>
<html>
<head>
  <script>
    gtag('consent', 'default', {
      'ad_storage': 'denied',
      'analytics_storage': 'denied',
      'ad_user_data': 'denied',
      'ad_personalization': 'denied',
      'wait_for_update': 500
    });
  </script>
  <script id="Cookiebot" src="https://consent.cookiebot.com/uc.js"></script>
  <script type="text/plain" data-cookieconsent="marketing" src="https://connect.facebook.net/en_US/fbevents.js"></script>
  <script type="application/ld+json">{"@context":"https://schema.org","sameAs":["https://analytics.tiktok.com/i18n/pixel/events.js"]}</script>
  <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-SAFE"></script>
</head>
<body><footer><a href="/privacy-policy">Privacy Policy</a></footer></body>
</html>`;

    const res = analyzeHtmlConsent(html, "https://gated.example.com", [], true);
    expect(res.score).toBe(100);
    expect(res.preConsentTrackers).toEqual([]);
    expect(res.scriptTrace?.map((s) => s.status)).toEqual(["pass", "pass"]);
  });
});
