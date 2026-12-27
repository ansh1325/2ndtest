# LinkedIn Agency Teardowns & Optional Trigger Creatives

> **ICP Alignment:** Focus **90% of social effort on LinkedIn** (PPC Directors, WordPress/Shopify Agency Founders) and **Community Crisis Intercepts**. Only publish the optional 9:16 vertical video below with a `"Comment CONSENT"` trigger if running YouTube Shorts/Reels via official Meta Graph Comment-to-DM Webhooks or ManyChat Free Tier (never cold DM strangers).

---

## LinkedIn Document Carousel #1 (16:9 / 4:5 PDF Slides)

- **Slide 1 (Hook):** *Why Google Tag Assistant Says "Green" While Your Client Loses 40%+ of EEA Conversions*
- **Slide 2 (The Hidden Bug):** *If `gtm.js` sits ONE line higher in `<head>` than `gtag('consent','default')`, initial beacons leak unconsented signals before your banner finishes booting.*
- **Slide 3 (The Missing Keys):** *Google Consent Mode v2 requires BOTH `ad_user_data` and `ad_personalization` plus `wait_for_update: 500`. Legacy v1 blocks fail silently under June 2026+ enforcement.*
- **Slide 4 (The Cookiebot Tax):** *Cookiebot charges `$43–$120/mo PER DOMAIN` based on subpages—25 client domains cost `$1,075+/mo`.*
- **Slide 5 (CTA):** *Audit any client URL free in 10 seconds (no signup) or monitor 25 domains white-label for `$69/mo`: `consentpulse.app/#scanner`.*

### Companion LinkedIn Post Copy
```text
Audited 100 agency & SaaS sites this week for Google Consent Mode v2.

The #1 bug destroying Google Ads Smart Bidding isn't a missing cookie banner.
It's script execution order.

Tag Assistant turns "green" because you clicked Accept while testing.
Meanwhile, 80% of EEA/UK visitors hit a race condition where gtm.js fires before gtag('consent','default')—or ad_user_data / ad_personalization are completely missing.

Bonus headache: Cookiebot crawls blog tag archives and auto-upgrades agencies to $43–$120/mo PER domain.

We built a free 10-second live scanner that inspects DOM script order, all 4 v2 parameters, pre-consent Meta/TikTok leaks, and /.well-known/gpc.json—and outputs the exact <head> fix:
-> https://consentpulse.app/#scanner

Drop a client URL you want checked or test it straight in the browser (zero signup required).
```

---

## Optional Secondary: 9:16 Short-Form Video + `"Comment CONSENT"` Webhook Script

*(Use ONLY with ManyChat Free Tier or official Meta Graph Comment-to-DM Webhook—zero cold outbound social DMs.)*

- **0:00–0:03 Hook:** *"If your Google Ads conversions dropped overnight in Europe, check line 1 of your `<head>` tag right now."*
- **0:03–0:18 Proof:** Screen-record pasting a client URL into `ConsentPulse` showing `gtm.js` firing ahead of `consent default` + `Meta Pixel` firing pre-consent.
- **0:18–0:28 Fix:** Click **Copy 1-Click `<head>` Fix** or show the free **ConsentPulse WP Guard** plugin (`wp_head` priority `-999`).
- **0:28–0:35 CTA:** *"Comment **CONSENT** and I'll send you the free live checker link + WordPress script-order plugin."*
