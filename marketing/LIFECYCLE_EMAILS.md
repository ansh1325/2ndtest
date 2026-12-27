# ConsentPulse Automated Lifecycle Email Sequence (Signup -> Activation -> Agency Upgrade)

> **Purpose:** Automated transactional/onboarding nurture triggered by free unauthenticated scans (`/?url=...`), new Free workspaces (`/signup`), and daily cron drift checks (`/api/cron/monitor`). Every email links directly back to the prospect's real live scan/dashboard data (`#0F2942` Swiss trust aesthetic, plain-text deliverability, unconditional opt-out).

---

## Email 1 — Instant Free-Scan Follow-Up (Trigger: Free Scan Completed + Optional Email Save or Signup)

- **Timing:** `T + 15 minutes`
- **Subject:** `Your ConsentPulse diagnostic for {{domain}} ({{score}}/100) + 1-click <head> fix`
- **Body:**
```text
Hi {{firstNameOrBrand}} team,

Thanks for running a live ConsentPulse scan on {{domain}}.

Here is what our engine saw in your raw HTML <head> response:
- Consent Mode v2 (all 4 signals): {{consentModeStatus}}
- Script Execution Order: {{scriptOrderStatus}}
- Pre-Consent Trackers Detected: {{preConsentTrackersSummary}}
- Detected CMP: {{cmpDetected}} ({{cmpCostNote}})

Copy-paste fix (must run BEFORE gtm.js / gtag.js):
https://consentpulse.app/r/{{reportSlug}}

If you manage WordPress client sites and don't want theme updates shifting script order again, install our optional free WP Guard connector from https://consentpulse.app/integrations — it pins Consent Mode defaults at wp_head priority -999.

Next step (takes 60 seconds): start your 14-day free trial (up to 5 domains monitored daily, zero credit card required):
https://consentpulse.app/signup?url={{encodedUrl}}

Best,
ConsentPulse Signals Team
---
Manage email preferences or reply "STOP" to unsubscribe.
```

---

## Email 2 — Day-2 Drift Reminder & Hidden Attribution Risk (Trigger: Free Workspace With `score < 80` OR No Verified Drift Monitor)

- **Timing:** `Day 2` (`48 hours` after signup)
- **Subject:** `{{domain}}: why Tag Assistant says green while Smart Bidding misses EEA signals`
- **Body:**
```text
Hi {{firstNameOrBrand}} team,

Quick follow-up on {{domain}} in your ConsentPulse workspace.

Most teams verify Consent Mode by clicking "Accept" inside Google Tag Assistant—which only proves consent *updates* work after human interaction.

What silently hurts Google Ads ROAS is the first 500 milliseconds before anyone clicks:
1. If gtm.js loads one line higher than gtag('consent','default'), initial hits carry wrong defaults.
2. If ad_user_data or ad_personalization is missing, EEA/UK modeled conversions quietly shut down.
3. A routine Shopify app embed or WordPress plugin update can break <head> order months after launch.

Upgrade to Solo Growth ($29/mo for 5 domains, unlimited subpages) to enable **daily automated drift alerts** before spend leaks:
https://consentpulse.app/pricing

Want to test a second client domain first? Paste any URL in your dashboard:
https://consentpulse.app/dashboard

Best,
ConsentPulse Signals Team
---
Reply "STOP" anytime to pause onboarding reminders.
```

---

## Email 3 — Day-5 Agency White-Label & Cookiebot Cost-Cut Offer (Trigger: Workspace Adds 1+ Domains or Scans Cookiebot/OneTrust URL)

- **Timing:** `Day 5` (`120 hours` after signup)
- **Subject:** `Cut {{cmpOrClientCount}} client CMP costs from $1,075+/mo to $69/mo flat (white-label)`
- **Body:**
```text
Hi {{firstNameOrBrand}} team,

If your agency manages 5 to 25+ client sites, per-domain CMP monitoring adds up fast—especially Cookiebot's automatic subpage upgrades ($43–$120/mo *per domain* whenever blog archives or WooCommerce tags cross 350 or 3,500 URLs).

With **ConsentPulse Agency Guard ($69/mo flat)**:
- Monitor up to **25 client domains** with **unlimited subpages** (zero auto-upgrade bills)
- **White-label** audit reports (`/r/...`) & privacy disclosure badges (all ConsentPulse footer branding stripped automatically)
- **GitHub Action CI PR checks** (`/integrations`) so devs never ship broken consent order to production
- Backed by our **30-day unconditional conversion-recovery guarantee**

Switch your workspace in two clicks inside Billing:
https://consentpulse.app/pricing

Need 100 domains? Agency Scale is $149/mo flat with full CI/API scale.

Best,
ConsentPulse Signals Team
---
Reply "STOP" to opt out of upgrade notifications.
```
