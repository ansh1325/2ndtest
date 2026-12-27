import { describe, expect, it } from "vitest";
import {
  buildPersonalizedOutreachEmail,
  getWarmupDailyCap,
  selectEligibleOutreachBatch,
  type OutreachLogEntry,
  type VerifiedLead,
} from "../../automations/send-verified-outreach";

describe("Gate 4 warmup-safe 3-touch outreach builder", () => {
  it("enforces 14-day sender domain warmup ramp limits", () => {
    expect(getWarmupDailyCap(1)).toBe(5);
    expect(getWarmupDailyCap(3)).toBe(5);
    expect(getWarmupDailyCap(4)).toBe(15);
    expect(getWarmupDailyCap(7)).toBe(15);
    expect(getWarmupDailyCap(8)).toBe(30);
    expect(getWarmupDailyCap(11)).toBe(30);
    expect(getWarmupDailyCap(12)).toBe(50);
    expect(getWarmupDailyCap(30)).toBe(50);
  });

  it("embeds personalized ?url= pre-scan link, honest zero-tracker copy, and 3-touch sequence", () => {
    const cookiebotLead: VerifiedLead = {
      id: 1,
      companyName: "Northstar WP Studio",
      email: "hello@northstarwp.example",
      domain: "northstarwp.example",
      websiteUrl: "https://northstarwp.example",
      cmpDetected: "Cookiebot",
      consentScore: 42,
      consentModeV2Present: false,
      consentOrderValid: false,
      preConsentTrackersCount: 2,
      hasTrackingScripts: true,
      detectedTrackers: ["Google Tag Manager (gtm.js)"],
      topDiagnosticHook: "Runs Cookiebot (missing Consent Mode v2 keys, Score 42/100)",
      preScanUrl: "https://consentpulse.app/?url=https%3A%2F%2Fnorthstarwp.example#scanner",
    };

    const t1 = buildPersonalizedOutreachEmail(cookiebotLead, "ConsentPulse Audits", 1);
    const t2 = buildPersonalizedOutreachEmail(cookiebotLead, "ConsentPulse Audits", 2);
    const t3 = buildPersonalizedOutreachEmail(cookiebotLead, "ConsentPulse Audits", 3);

    expect(t1.subject).toContain("northstarwp.example");
    expect(t1.subject).toContain("Cookiebot");
    expect(t1.text).toContain("Hi Northstar WP Studio team,");
    expect(t1.text).toContain("?url=https%3A%2F%2Fnorthstarwp.example#scanner");
    expect(t1.text).toContain('reply "STOP"');
    expect(t2.subject).toMatch(/^Re: /);
    expect(t2.text).toContain("Day +3");
    expect(t3.text).toContain("$69/mo flat");
    expect(t1.text).toContain("14-day free trial");

    // Zero-tracker static sites must never receive fake 0/100 claims or mambalabsdev username greetings
    const zeroTrackerLead: VerifiedLead = {
      id: 2,
      companyName: "mambalabsdev",
      email: "support@apify.example",
      domain: "apify.example",
      websiteUrl: "https://apify.example",
      cmpDetected: "None Detected",
      consentScore: 86,
      consentModeV2Present: false,
      consentOrderValid: false,
      preConsentTrackersCount: 0,
      hasTrackingScripts: false,
      detectedTrackers: [],
      topDiagnosticHook: "No GTM/Google Ads or analytics tags found in initial HTML; Privacy link detected",
      preScanUrl: "https://consentpulse.app/?url=https%3A%2F%2Fapify.example#scanner",
    };

    const cleanMsg = buildPersonalizedOutreachEmail(zeroTrackerLead, "ConsentPulse Audits", 1);
    expect(cleanMsg.text).toContain("Hi apify.example team,");
    expect(cleanMsg.subject).not.toContain("0/100");
    expect(cleanMsg.text).toContain("no GTM, Google Ads, or third-party tracking pixels fired");

    // Sequence progression respects Day +3 and Day +7 timing & opt-outs
    const now = Date.parse("2026-12-26T12:00:00Z");
    const logEntries: OutreachLogEntry[] = [
      {
        email: "hello@northstarwp.example",
        domain: "northstarwp.example",
        touch: 1,
        sentAt: "2026-12-22T12:00:00Z", // 4 days ago -> ready for Touch 2
        dateKey: "2026-12-22",
        subject: t1.subject,
        mode: "live",
      },
    ];
    const batch = selectEligibleOutreachBatch(
      [zeroTrackerLead, cookiebotLead],
      logEntries,
      new Set(["support@apify.example"]),
      now,
      5,
    );
    expect(batch).toHaveLength(1);
    expect(batch[0].lead.email).toBe("hello@northstarwp.example");
    expect(batch[0].touch).toBe(2);
  });
});
