export interface ComparePageData {
  slug: string;
  competitor: string;
  title: string;
  description: string;
  headline: string;
  painSummary: string;
  competitorCost: string;
  consentPulseCost: string;
  rows: Array<{ feature: string; competitorVal: string; consentPulseVal: string }>;
  faqs: Array<{ q: string; a: string }>;
}

export interface ToolPageData {
  slug: string;
  title: string;
  description: string;
  headline: string;
  subheadline: string;
  checks: string[];
}

export interface ForSegmentData {
  slug: string;
  title: string;
  description: string;
  headline: string;
  subheadline: string;
  bullets: string[];
}

export const COMPARE_PAGES: ComparePageData[] = [
  {
    slug: "cookiebot-alternative",
    competitor: "Cookiebot",
    title: "Flat-Rate Cookiebot Alternative — Zero Subpage Auto-Upgrades",
    description:
      "Stop paying $43–$120/mo per domain when Cookiebot's subpage crawler auto-upgrades your sites. Audit Consent Mode v2 and monitor 25 domains for $69/mo.",
    headline: "The Flat-Rate Cookiebot Alternative With Zero Subpage Auto-Upgrades",
    painSummary:
      "Cookiebot crawls your client domains monthly and bumps bills from $10 to $43–$120/mo per domain whenever blog archives, WooCommerce filters, or Shopify collections cross subpage limits.",
    competitorCost: "$43–$120 / domain / mo",
    consentPulseCost: "$69 / mo for 25 domains",
    rows: [
      { feature: "Subpage limit surprises", competitorVal: "Auto-upgrades at 50 / 350 / 3,500 / 7,000 URLs", consentPulseVal: "Unlimited subpages on every tier" },
      { feature: "25 client domains cost", competitorVal: "$1,075 / mo (Medium tier)", consentPulseVal: "$69 / mo flat (Agency plan)" },
      { feature: "Script-order Consent Mode v2 audit", competitorVal: "Not flagged when GTM loads early", consentPulseVal: "Automated DOM-order verification" },
      { feature: "White-label agency reports", competitorVal: "Enterprise reseller tiers only", consentPulseVal: "Included on Agency ($69/mo)" },
    ],
    faqs: [
      {
        q: "Does ConsentPulse ever auto-upgrade my bill if a client adds 2,000 blog posts?",
        a: "Never. ConsentPulse bills strictly per monitored domain with unlimited subpages per site.",
      },
      {
        q: "Can ConsentPulse audit an existing Cookiebot setup before we migrate?",
        a: "Yes. Run any client domain in the live scanner below to check ad_user_data, ad_personalization, script order, and pre-consent tracker leaks.",
      },
    ],
  },
  {
    slug: "onetrust-alternative",
    competitor: "OneTrust",
    title: "Lightweight OneTrust Alternative for Growth Teams & Agencies",
    description:
      "Replace slow enterprise scripts and $10,000+/yr OneTrust contracts with fast Consent Mode v2 verification and continuous tracker leak monitoring.",
    headline: "Skip OneTrust's $10k+/yr Enterprise Contract & Script Bloat",
    painSummary:
      "OneTrust is built for Fortune 500 legal departments—requiring long sales cycles, heavy JavaScript bundles that slow LCP, and opaque annual renewals.",
    competitorCost: "$10,000+ / year",
    consentPulseCost: "From $29 / month",
    rows: [
      { feature: "Pricing transparency", competitorVal: "Sales quote + multi-year lock-in", consentPulseVal: "Public flat monthly pricing ($29–$149/mo)" },
      { feature: "Time to live audit", competitorVal: "Weeks of onboarding", consentPulseVal: "Under 10 seconds unauthenticated" },
      { feature: "Core Web Vitals overhead", competitorVal: "Heavy multi-bundle CMP script", consentPulseVal: "Zero runtime bloat from passive monitor" },
      { feature: "Tamper-evident compliance log", competitorVal: "Enterprise add-on", consentPulseVal: "SHA-256 hash-chained ledger included" },
    ],
    faqs: [
      {
        q: "Can agencies audit OneTrust deployments for silent Google Ads conversion drops?",
        a: "Yes. ConsentPulse inspects initial HTML and script ordering to verify OneTrust triggers Consent Mode v2 defaults before gtm.js fires.",
      },
    ],
  },
  {
    slug: "cookieyes-alternative",
    competitor: "CookieYes",
    title: "CookieYes Alternative Without Pageview Caps",
    description:
      "Monitor high-traffic e-commerce and content websites without paying traffic overages when seasonal campaigns spike pageviews.",
    headline: "High-Traffic Consent Monitoring Without Pageview Tier Traps",
    painSummary:
      "Traffic-metered consent tools penalize successful Black Friday or viral campaigns by capping monthly pageviews.",
    competitorCost: "Per-domain pageview tiers",
    consentPulseCost: "$29 / mo for 5 domains",
    rows: [
      { feature: "Traffic / pageview caps", competitorVal: "Metered monthly pageviews", consentPulseVal: "Unlimited visitor traffic & subpages" },
      { feature: "Pre-consent pixel leak detection", competitorVal: "Basic cookie inventory", consentPulseVal: "Checks Meta, TikTok, LinkedIn, GA4 & Set-Cookie" },
      { feature: "CI/CD deployment checks", competitorVal: "Not included", consentPulseVal: "Webhook endpoint for PR deploys" },
    ],
    faqs: [
      {
        q: "Does ConsentPulse count visitor pageviews?",
        a: "No. Your monthly price depends only on how many domains you actively monitor.",
      },
    ],
  },
  {
    slug: "usercentrics-alternative",
    competitor: "Usercentrics",
    title: "Usercentrics Alternative for Multi-Client Agencies",
    description:
      "Audit Consent Mode v2 across all 25+ client properties from one flat-rate dashboard without session-based overages.",
    headline: "Agency-First Consent Monitoring Without Session Metering",
    painSummary:
      "Session-metered CMP plans make agency margin forecasting difficult across seasonal client stores.",
    competitorCost: "Session-tiered per site",
    consentPulseCost: "$69 / mo for 25 domains",
    rows: [
      { feature: "Agency multi-tenant dashboard", competitorVal: "Higher agency contracts", consentPulseVal: "Included on $69/mo Agency plan" },
      { feature: "GPC .well-known/gpc.json check", competitorVal: "Manual verification", consentPulseVal: "Automated on every scan" },
    ],
    faqs: [
      {
        q: "Can I white-label reports for clients?",
        a: "Yes. Agency and Scale workspaces automatically strip ConsentPulse branding from shared reports and embeds.",
      },
    ],
  },
];

export const TOOL_PAGES: ToolPageData[] = [
  {
    slug: "consent-mode-v2-checker",
    title: "Free Google Consent Mode v2 Checker (Live URL Scan)",
    description:
      "Verify ad_storage, analytics_storage, ad_user_data, ad_personalization, wait_for_update, and GTM execution order in seconds.",
    headline: "Free Google Consent Mode v2 Live Checker",
    subheadline:
      "Test any domain right now to catch missing v2 parameters and Tag Assistant false positives before June 2026+ Google Ads enforcement throttles your Smart Bidding.",
    checks: [
      "Detects gtag('consent','default') and dataLayer consent commands in DOM order",
      "Verifies all 4 mandatory v2 keys: ad_storage, analytics_storage, ad_user_data, ad_personalization",
      "Confirms consent default runs BEFORE gtag.js / gtm.js loads",
      "Checks wait_for_update async CMP grace timing",
    ],
  },
  {
    slug: "pre-consent-tracker-scanner",
    title: "Free Pre-Consent Tracking Pixel & Cookie Leak Scanner",
    description:
      "See which Meta, TikTok, LinkedIn, HubSpot, and GA4 scripts fire before visitor consent on your site.",
    headline: "Pre-Consent Tracker & Cookie Leak Scanner",
    subheadline:
      "Find third-party marketing pixels and unflagged Set-Cookie tracking cookies firing prior to visitor consent.",
    checks: [
      "Detects un-gated Meta Pixel (fbevents.js), TikTok Pixel, LinkedIn Insight, HubSpot & Hotjar",
      "Inspects initial HTTP Set-Cookie headers for _ga, _fbp, _gcl_au & missing Secure/SameSite",
      "Identifies CMP vendor (Cookiebot, OneTrust, CookieYes, Complianz, Shopify Privacy)",
    ],
  },
  {
    slug: "gpc-compliance-checker",
    title: "Free Global Privacy Control (/.well-known/gpc.json) Checker",
    description:
      "Verify whether your website exposes valid CCPA/CPRA Global Privacy Control metadata and privacy policy links.",
    headline: "Global Privacy Control (GPC) & Privacy Link Auditor",
    subheadline:
      "Verify machine-readable /.well-known/gpc.json support and accessible Privacy/Cookie Policy links for CCPA/CPRA readiness.",
    checks: [
      "Fetches /.well-known/gpc.json securely and validates {\"gpc\": true}",
      "Verifies accessible Privacy Policy & Cookie Policy hyperlinks in DOM",
      "Generates ready-to-paste remediations for missing privacy disclosures",
    ],
  },
  {
    slug: "gtm-consent-order-debugger",
    title: "GTM Consent Initialization Script-Order Debugger",
    description:
      "Catch the #1 Google Tag Manager Consent Mode bug: loading gtm.js above gtag('consent', 'default').",
    headline: "Google Tag Manager Consent Script-Order Debugger",
    subheadline:
      "When gtm.js executes before gtag('consent','default'), initial beacons leak unconsented signals even if Tag Assistant later turns green.",
    checks: [
      "Compares exact DOM <script> index of consent default vs gtm.js / gtag.js",
      "Outputs an exact top-of-<head> JavaScript snippet ready to copy-paste",
      "Pairs with our free WordPress ConsentPulse Guard plugin for wp_head priority 0",
    ],
  },
];

export const FOR_PAGES: ForSegmentData[] = [
  {
    slug: "ppc-agencies",
    title: "Consent Mode v2 Monitoring for PPC & Performance Agencies",
    description:
      "Protect Google Ads Smart Bidding and EEA remarketing across 25 client domains for $69/mo with white-label audit reports.",
    headline: "Protect Every Client's Google Ads Conversions for $2.76/Domain",
    subheadline:
      "One theme update or GTM publish can wipe out Consent Mode v2 overnight. Catch script-order drift automatically before client ROAS collapses.",
    bullets: [
      "Monitor 25 client sites for $69/mo (Agency) vs $1,075/mo on Cookiebot",
      "Send pre-audit reports to prospects with ?url= live proof",
      "White-label shareable reports and embeddable badges automatically",
    ],
  },
  {
    slug: "wordpress-agencies",
    title: "Flat-Rate Compliance & Consent Guard for WordPress Agencies",
    description:
      "Stop getting penalized by Cookiebot when WordPress tag/category archives cross 350 or 3,500 subpages.",
    headline: "Built for WordPress Agencies Tired of Subpage Billing Spikes",
    subheadline:
      "WordPress tag archives, WooCommerce filters, and multilingual plugins multiply URLs fast. Monitor unlimited subpages per site at one predictable rate.",
    bullets: [
      "Includes free ConsentPulse WP Guard plugin pinning consent default at wp_head priority 0",
      "Detects Complianz, CookieYes, Cookiebot, and raw Meta/GA4 theme leaks",
      "Daily cron monitoring across your full agency portfolio",
    ],
  },
  {
    slug: "shopify-plus-brands",
    title: "Shopify & DTC Consent Mode v2 + Pixel Leak Guard",
    description:
      "Verify Shopify Customer Privacy integration, Meta Pixel gating, and Google Consent Mode v2 signals before ad spend wastes.",
    headline: "Verify Shopify Customer Privacy & Ad Signal Integrity",
    subheadline:
      "Apps and theme snippets frequently inject Klaviyo, Meta, and TikTok pixels outside consent controls. Catch leaks in 5 seconds.",
    bullets: [
      "Detects Shopify Customer Privacy API vs un-gated third-party app pixels",
      "Protects Google Ads Enhanced Conversions and EEA remarketing",
      "Zero storefront JavaScript overhead from external passive scans",
    ],
  },
  {
    slug: "b2b-saas-marketing",
    title: "B2B SaaS Growth & Marketing Ops Consent Monitor",
    description:
      "Ensure HubSpot, LinkedIn Insight Tag, GA4, and GTM obey regional consent defaults across marketing sites and docs.",
    headline: "Keep HubSpot, LinkedIn Insight & GA4 Compliant Across Deployments",
    subheadline:
      "Use our CI webhook in GitHub Actions to prevent marketing landing page PRs from breaking Consent Mode v2 in production.",
    bullets: [
      "CI/CD audit endpoint (/api/ci/audit) verifies rendered HTML before deploy",
      "Tracks LinkedIn Insight, HubSpot, Clarity, Hotjar, and GTM leaks",
      "Tamper-evident SHA-256 audit ledger for enterprise vendor security questionnaires",
    ],
  },
];
