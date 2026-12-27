# Copy-Paste `/automation` Commands (Antigravity `$0` Autonomous Growth)

Paste any of the prompts below directly into Antigravity once your `.env` secrets are populated. See `automations/HERMES_AND_REQUIREMENTS.md` for why Hermes Agent is optional and which tokens power each script.

---

## Automation 1 — Daily 3-Touch Warmup-Safe Pre-Scanned Outreach (Weekdays 9:30 AM)
```text
/automation Every weekday at 9:30 AM local time, run `npx tsx automations/send-verified-outreach.ts --warmup-day=<CURRENT_DAY_NUMBER>` in d:\2ndtest (incrementing warmup day from Day 1 based on the first live date in leads/outreach_log.json). Verify sender SPF/DKIM/DMARC pre-flight passes, progress leads through Touch 1 -> Day +3 Touch 2 -> Day +7 Touch 3 while honoring leads/opt_out_list.json, then run `npx tsx scripts/funnel-tracker.ts` and summarize Touch 1/2/3 counts sent today.
```

---

## Automation 2 — Daily Problem-Filtered Crisis-Signal Community Radar (Weekdays 11:00 AM)
```text
/automation Every weekday at 11:00 AM local time, run `npx tsx automations/crisis-signal-radar.ts` in d:\2ndtest to scan r/PPC, r/Wordpress, r/analytics, r/googleads, r/gdpr, and Hacker News (`tags=story` with strict title + problem-intent filtering) for live Consent Mode v2, Google Ads conversion drop, and Cookiebot billing threads, and summarize the top 5 thread-specific replies from marketing/crisis_signal_digest.md for review.
```

---

## Automation 3 — Official-API Social & Canonical Article Publisher (Tuesdays & Thursdays 10:00 AM)
```text
/automation Every Tuesday and Thursday at 10:00 AM local time, run `npx tsx automations/publish-content.ts` in d:\2ndtest to publish unsent LinkedIn teardowns (`marketing/creatives/slides/slide-1.png`..`slide-5.png`), X posts, and optional Dev.to / Hashnode canonical articles (`marketing/articles/*.md`) using idempotent tracking in leads/publish_log.json, and notify me of published URLs.
```

---

## Automation 4 — Daily Production Domain Drift Cron (02:00 UTC)
*(Free cloud alternative: GitHub Actions `.github/workflows/cron-monitor.yml` executes this daily at 02:00 UTC for `$0`.)*
```text
/automation Every day at 02:00 UTC, send an authenticated POST request to `$NEXT_PUBLIC_APP_URL/api/cron/monitor` with `Authorization: Bearer $CRON_SECRET` and alert me immediately if any monitored client workspace drops below score 80 or leaks pre-consent pixels.
```

---

## Automation 5 — Weekly Funnel & `$1,000+` MRR Audit (Fridays 5:00 PM)
```text
/automation Every Friday at 5:00 PM local time, run `npx tsx scripts/funnel-tracker.ts` in d:\2ndtest, compare leads/funnel_tracker.json actuals (email sends, replies, scans, signups, paid MRR) against the 30-day $1,000 MRR benchmarks, and recommend which P1 channel to double down on next week.
```
