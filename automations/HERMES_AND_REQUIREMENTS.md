# Hermes Agent Decision & Exact Launch Requirements

## 1. Is Hermes Agent Required? — Clear Verdict

**No — Hermes Agent is NOT required to launch or run ConsentPulse at `$0/month`.**

- **Built-In `$0` Execution Path (Default):** All Gate 3–4 automations run natively via **Antigravity `/automation`** schedules on your workstation plus **GitHub Actions cron** ([`.github/workflows/cron-monitor.yml`](../.github/workflows/cron-monitor.yml)) for **`$0/month`**:
  - Daily warmup-safe 3-touch verified outreach (`automations/send-verified-outreach.ts`)
  - Daily problem-filtered crisis-signal community radar (`automations/crisis-signal-radar.ts`)
  - Daily official-API social & canonical article publisher (`automations/publish-content.ts`)
  - Daily SaaS production drift scan (`/api/cron/monitor`)
  - Weekly KPI & `$1,000+ MRR` funnel tracking (`scripts/funnel-tracker.ts`)
- **When to Add Hermes Agent (Optional 24/7 Cloud Upgrade):** Deploy Hermes Agent **only if** you move to a continuous **24/7 VPS** (e.g., **Oracle Cloud Always Free ARM**) and want:
  - Mobile **Telegram/WhatsApp phone approvals** (`TELEGRAM_BOT_TOKEN`) before posting community crisis replies (`automations/crisis-signal-radar.ts`)
  - Interactive `"Comment CONSENT"` DM webhook orchestration & follow-up routing
  - Browser-assisted publishing for platforms lacking free open write APIs (Instagram carousel/Reels web posting, Medium manual Import-a-Story automation, LinkedIn PDF Document Carousel uploads)
  - Required Hermes credentials when enabling it later: **`OPENROUTER_API_KEY`** + **`TELEGRAM_BOT_TOKEN`** + Always-Free Oracle ARM VPS host.

---

## 2. Exact Accounts, Credentials & DNS Pre-Flight Required

### A. Production Hosting, Database & Security Secrets (`$0` Tier)
- **Host:** **Vercel Pro (`$20/mo`)** (GitHub repo `https://github.com/ansh1325/2ndtest` connects directly; **note:** Vercel Hobby `$0` ToS forbids commercial paid SaaS) OR **$0 Commercial Hosts**: **Netlify Free** (`netlify.toml` ready) / **Oracle Cloud Always Free ARM / Google Cloud Run** (`Dockerfile` ready).
- **Domain:** `NEXT_PUBLIC_APP_URL` + `ALLOWED_APP_HOSTS` (or automatic `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` on Vercel).
- **Postgres (`$0`):** `DATABASE_URL` (Neon Free Postgres WebSocket Pool, or `DB_DRIVER=tcp` for Docker/VPS Postgres).
- **Redis (`$0` Optional):** `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (falls back automatically to Postgres `rate_limit_buckets`).
- **Secrets:** `SESSION_SECRET`, `CRON_SECRET`, `CI_INGEST_SECRET` (`64`-char random hex strings).

### B. Commercial Billing & Payouts (India-Accessible MoR Today + Future Stripe)
Set `PAYMENT_PROVIDER=auto` (prioritizes **Creem -> Dodo -> Stripe**) or switch explicitly to `stripe` later with zero code changes:
- **Recommended Lowest-Fee India MoR — Creem (`3.9% + $0.40` flat MoR, global VAT handled, no GSTIN needed):**
  - `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET` (pointing to `/api/webhooks/creem`)
  - `CREEM_PRODUCT_SOLO` (`$29`), `CREEM_PRODUCT_AGENCY` (`$69`), `CREEM_PRODUCT_SCALE` (`$149`)
- **Backup India-Native MoR — Dodo Payments (`4.5% + $0.40` US / `6% + $0.40` intl, Persona Individual KYC):**
  - `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY` (pointing to `/api/webhooks/dodo`), `DODO_PAYMENTS_ENVIRONMENT=live_mode`
  - `DODO_PRODUCT_SOLO`, `DODO_PRODUCT_AGENCY`, `DODO_PRODUCT_SCALE`
- **Future Stripe Ready (`PAYMENT_PROVIDER=stripe`):**
  - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (`/api/webhooks/stripe`), `STRIPE_PRICE_SOLO`, `STRIPE_PRICE_AGENCY`, `STRIPE_PRICE_SCALE`

### C. Outbound Email Domain & `$0` Organic Channel Tokens
- **Warmed Sending Domain + SMTP (`send-verified-outreach.ts`):** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SENDER_EMAIL`, `SENDER_NAME`, `DKIM_SELECTOR` on a secondary outreach domain with verified **SPF (`v=spf1`), DKIM, and DMARC (`v=dmarc1`)** DNS records.
- **LinkedIn (Primary Social):** `LINKEDIN_ACCESS_TOKEN` + `LINKEDIN_AUTHOR_URN` (for `automations/publish-content.ts` + uploading `marketing/creatives/slides/slide-1.png`..`slide-5.png`).
- **X Free API v2:** `X_OAUTH2_ACCESS_TOKEN` / `X_BEARER_TOKEN` for practitioner thread snippets.
- **YouTube Data API v3 / Meta `"Comment CONSENT"` Webhook:** `YOUTUBE_ACCESS_TOKEN`, `META_VERIFY_TOKEN` / `META_PAGE_ACCESS_TOKEN` (zero cold DM spam).
- **Optional Canonical / Secondary Syndication (P2):** `DEVTO_API_KEY`, `HASHNODE_PAT` + `HASHNODE_PUBLICATION_ID`, `BLUESKY_HANDLE` + `BLUESKY_APP_PASSWORD`, and Medium Import-a-Story (`marketing/articles/*.md`).
- **Optional `/integrations` Ecosystem Connector:** WordPress.org Plugin Directory publisher account (`trojan-horse/consentpulse-wp-guard/`).
