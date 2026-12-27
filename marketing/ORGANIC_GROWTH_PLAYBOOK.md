# Gate 4: ICP-First `$0` Organic Growth Playbook

## 1. Autonomous Channel Selection Loop (Buyer Habitat Audit Scoring)

Channels are scored on **`(Buyer Intent × ICP Concentration × $0 Reach)`** (1–10 each, `/30` max) strictly from Gate 1's Buyer Habitat Audit—never from API convenience:

| Channel | Buyer Intent | ICP Concentration | $0 Reach | Score (/30) | Priority |
|---|---|---|---|---|---|
| **1. Stateful 3-Touch `?url=` Cold Outreach** (`automations/send-verified-outreach.ts`) | 10 | 10 (Verified agencies & tracked sites) | 9 | **29** | **P1 (Primary)** |
| **2. On-Site Programmatic SEO** (`/compare/*`, `/tools/*`, `/for/*`, `/integrations`) | 10 | 9 (High-intent Google searchers) | 9 | **28** | **P1 (Primary)** |
| **3. Crisis-Signal Community Intercept & LinkedIn Carousels** (`r/PPC`, `r/Wordpress`, HN `tags=story`, `slide-1..5.png`) | 9 | 9 (Active ad/CMP emergencies) | 9 | **27** | **P1 (Primary)** |
| **4. YouTube Shorts & Meta Keyword Triggers** (`creatives-and-reel-studio.html`, `CONSENT` webhook only) | 7 | 7 (Zero cold DM spam) | 8 | **22** | **P2 (Triggered)** |
| **Optional `/integrations` Lead-Magnet Connectors** (WP Guard + GitHub Action) | 8 | 8 (Additive signup funnels) | 8 | **24** | *Optional Additive Connector* |
| **Dev.to / Hashnode / Medium Canonical Syndication** (`marketing/articles/*.md`) | 5 | 4 (General devs, secondary SEO links) | 7 | **16** | *Optional Secondary (P2)* |
| **Bluesky / Cold Social DMs** | 2 | 2 (Low agency density; spam/ban risk) | 3 | **7** | *Rejected (Zero Cold DM Spam)* |

---

## 2. Core Product-Native `$0` Acquisition Engines

1. **On-Site pSEO Funnel (`src/app/compare/*`, `/tools/*`, `/for/*`, `/integrations`, `sitemap.ts`, `robots.ts`):**
   Captures searches like `"cookiebot alternative flat pricing"`, `"google consent mode v2 checker"`, and `"pre-consent tracker scanner"`, routing visitors directly into `/#scanner`.
2. **Stateful 3-Touch Pre-Scanned Outbound (`automations/send-verified-outreach.ts`):**
   - **Touch 1 -> Day +3 Touch 2 -> Day +7 Touch 3** tracked in `leads/outreach_log.json`.
   - Links each prospect directly to **their own pre-scanned URL** (`/?url=https://theirdomain.com#scanner`), enforces a strict **14-day sender warmup (`5 -> 15 -> 30 -> 50/day`)**, blocks live sends without valid **SPF/DKIM/DMARC**, honors `leads/opt_out_list.json` + `"STOP"` footer, and prioritizes tracked/paid-CMP sites first (never asserting deceptive `"0/100"` scores on zero-tracker sites).
3. **Product Lifecycle Onboarding & Free-Tier Attribution (`marketing/LIFECYCLE_EMAILS.md`):**
   - Automated scan follow-up (`T+15m`) -> Day-2 drift reminder -> Day-5 `$69/mo` white-label upgrade email.
   - Free public `/r/[slug]` reports carry `"Consent Signals Verified by ConsentPulse"` backlinking to `/?url=...#scanner`; paid Agency/Scale workspaces strip ConsentPulse branding automatically.
4. **Optional Additive `/integrations` Lead-Magnet Connectors (`trojan-horse/`):**
   - ConsentPulse's core product is the multi-tenant Consent Mode v2 monitoring SaaS.
   - `trojan-horse/consentpulse-wp-guard/` (WordPress connector) and `trojan-horse/github-action/consentpulse-ci.yml` (CI PR gate) serve purely as **optional free `/integrations` lead-magnet connectors** that link operators back into ConsentPulse workspaces.
5. **Visuals, Studio & Official-API Publishing (`automations/publish-content.ts`):**
   - 4 brand visuals (`marketing/creatives/*.jpg`), interactive Reel & Carousel Studio (`automations/creatives-and-reel-studio.html`), exported Playwright slide PNGs (`marketing/creatives/slides/slide-1.png`..`slide-5.png`), canonical SEO articles (`marketing/articles/*.md`), strictly filtered HN-story & Reddit crisis radar (`automations/crisis-signal-radar.ts`), and automated official API publishing (`LinkedIn`, `X v2`, `YouTube Shorts metadata`, `Dev.to`, `Hashnode`, and inbound-only `"Comment CONSENT"` Meta webhooks).
