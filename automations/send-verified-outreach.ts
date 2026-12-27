import dns from "node:dns/promises";
import fs from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { writeTextAtomic } from "../scripts/lib/evergreen-runner";

export interface VerifiedLead {
  id: number;
  companyName: string;
  email: string;
  domain: string;
  websiteUrl: string;
  cmpDetected: string;
  consentScore: number;
  consentModeV2Present: boolean;
  consentOrderValid: boolean;
  preConsentTrackersCount: number;
  hasTrackingScripts?: boolean;
  detectedTrackers?: string[];
  topDiagnosticHook: string;
  preScanUrl: string;
}

export interface OutreachLogEntry {
  email: string;
  domain: string;
  touch?: 1 | 2 | 3;
  sentAt: string;
  dateKey: string;
  subject: string;
  mode: "dry-run" | "live";
}

export interface PlannedOutreachTouch {
  lead: VerifiedLead;
  touch: 1 | 2 | 3;
}

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://consentpulse.app").replace(/\/$/, "");

const DAY_MS = 86_400_000;

export function getWarmupDailyCap(warmupDay: number): number {
  if (warmupDay <= 3) return 5;
  if (warmupDay <= 7) return 15;
  if (warmupDay <= 11) return 30;
  return 50;
}

function parseCliArgs() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  let warmupDay = 1;
  const dayFlag = args.find((a) => a.startsWith("--warmup-day="));
  if (dayFlag) {
    warmupDay = Math.max(1, Number.parseInt(dayFlag.split("=")[1] || "1", 10) || 1);
  }
  return { dryRun, warmupDay };
}

async function verifySenderDomainDns(senderEmail: string, dkimSelector: string): Promise<void> {
  const domain = senderEmail.split("@")[1]?.trim().toLowerCase();
  if (!domain) throw new Error("Invalid SENDER_EMAIL");

  const spfRecords = await dns.resolveTxt(domain).catch(() => []);
  const hasSpf = spfRecords.some((chunks) => chunks.join("").toLowerCase().includes("v=spf1"));
  if (!hasSpf) {
    throw new Error(`Pre-flight blocked: sender domain ${domain} lacks an SPF (v=spf1) TXT record.`);
  }

  const dmarcRecords = await dns.resolveTxt(`_dmarc.${domain}`).catch(() => []);
  const hasDmarc = dmarcRecords.some((chunks) => chunks.join("").toLowerCase().includes("v=dmarc1"));
  if (!hasDmarc) {
    throw new Error(`Pre-flight blocked: sender domain ${domain} lacks a _dmarc.${domain} (v=DMARC1) record.`);
  }

  const dkimRecords = await dns.resolveTxt(`${dkimSelector}._domainkey.${domain}`).catch(() => []);
  if (dkimRecords.length === 0) {
    throw new Error(
      `Pre-flight blocked: no DKIM TXT record found at ${dkimSelector}._domainkey.${domain}.`,
    );
  }
}

export function formatGreetingTarget(companyName: string, domain: string): string {
  const clean = companyName.trim();
  if (
    !clean ||
    /^(github actions|npm|release|ci|admin|owner|publisher|deploy|mambalabsdev|brentvatne|adobe-admin|torichancapgo)$/i.test(clean) ||
    /-bot$/i.test(clean) ||
    /_/.test(clean)
  ) {
    return domain;
  }
  return clean;
}

function getLeadPriorityScore(lead: VerifiedLead, touch: 1 | 2 | 3): number {
  let rank = 0;
  // Active tracked/CMP leads always rank dramatically higher than zero-tracker static sites
  if (lead.cmpDetected === "Cookiebot" || lead.cmpDetected === "OneTrust") rank += 400;
  else if (lead.cmpDetected !== "None Detected") rank += 220;
  if (lead.hasTrackingScripts !== false) rank += 200;
  if (lead.hasTrackingScripts !== false && !lead.consentModeV2Present) rank += 80;
  if (lead.hasTrackingScripts !== false && !lead.consentOrderValid) rank += 50;
  if (lead.preConsentTrackersCount > 0) rank += 40 + Math.min(30, lead.preConsentTrackersCount * 10);
  // Follow-up touches finish warm prospects already in sequence
  if (touch === 2) rank += 60;
  if (touch === 3) rank += 50;
  return rank;
}

export function selectEligibleOutreachBatch(
  leads: VerifiedLead[],
  logEntries: OutreachLogEntry[],
  optOutValues: Set<string>,
  nowMs: number,
  remainingToday: number,
): PlannedOutreachTouch[] {
  const liveByEmail = new Map<string, { maxTouch: 0 | 1 | 2 | 3; lastSentMs: number }>();

  for (const entry of logEntries) {
    if (entry.mode !== "live") continue;
    const key = entry.email.toLowerCase();
    const touch: 1 | 2 | 3 = entry.touch === 2 || entry.touch === 3 ? entry.touch : 1;
    const sentMs = Date.parse(entry.sentAt) || 0;
    const prev = liveByEmail.get(key);
    if (!prev || touch > prev.maxTouch || sentMs > prev.lastSentMs) {
      liveByEmail.set(key, {
        maxTouch: prev ? (Math.max(prev.maxTouch, touch) as 0 | 1 | 2 | 3) : touch,
        lastSentMs: Math.max(prev?.lastSentMs ?? 0, sentMs),
      });
    }
  }

  const candidates: PlannedOutreachTouch[] = [];
  for (const lead of leads) {
    const emailKey = lead.email.toLowerCase();
    const domainKey = lead.domain.toLowerCase();
    if (optOutValues.has(emailKey) || optOutValues.has(domainKey)) continue;

    const history = liveByEmail.get(emailKey);
    if (!history) {
      candidates.push({ lead, touch: 1 });
      continue;
    }

    const elapsedMs = nowMs - history.lastSentMs;
    if (history.maxTouch === 1 && elapsedMs >= 3 * DAY_MS) {
      candidates.push({ lead, touch: 2 });
    } else if (history.maxTouch === 2 && elapsedMs >= 4 * DAY_MS) {
      // Touch 2 fires >= Day +3; waiting >= 4 more days completes Day +7 cadence
      candidates.push({ lead, touch: 3 });
    }
  }

  candidates.sort((a, b) => getLeadPriorityScore(b.lead, b.touch) - getLeadPriorityScore(a.lead, a.touch));
  return candidates.slice(0, Math.max(0, remainingToday));
}

export function buildPersonalizedOutreachEmail(lead: VerifiedLead, senderName: string, touch: 1 | 2 | 3 = 1) {
  const greetingName = formatGreetingTarget(lead.companyName, lead.domain);
  const hasTracking = lead.hasTrackingScripts !== false;
  const isExpensiveCmp = lead.cmpDetected === "Cookiebot" || lead.cmpDetected === "OneTrust";
  const trackerDetail = lead.detectedTrackers?.length ? lead.detectedTrackers.slice(0, 2).join(" & ") : "your analytics tags";

  const baseSubject = isExpensiveCmp
    ? `${lead.domain}: cutting ${lead.cmpDetected} fees + Consent Mode v2 check`
    : hasTracking
      ? `${lead.domain}: Consent Mode v2 & tag order audit (${lead.consentScore}/100)`
      : `${lead.domain}: Privacy policy & GPC endpoint check`;

  const subject =
    touch === 1
      ? baseSubject
      : touch === 2
        ? `Re: ${baseSubject}`
        : `Closing the loop: ${lead.domain} consent & GPC check`;

  let bodyCore: string[];
  if (touch === 1) {
    const hookLine = isExpensiveCmp
      ? `I checked ${lead.domain} and noticed you currently run ${lead.cmpDetected} (which auto-upgrades bills when subpages cross tier limits). Diagnostic note: ${lead.topDiagnosticHook}.`
      : !hasTracking
        ? `I checked ${lead.domain}'s raw HTML—no GTM, Google Ads, or third-party tracking pixels fired in initial HTML (${lead.topDiagnosticHook}). If your marketing team adds client-side ad pixels or GTM later, keeping Consent Mode v2 + /.well-known/gpc.json verified ensures clean attribution.`
        : !lead.consentModeV2Present
          ? `Running a raw HTML check on ${lead.domain} showed ${trackerDetail} without Consent Mode v2 signals (ad_user_data / ad_personalization), which limits Google Ads EEA/UK conversion modeling.`
          : !lead.consentOrderValid
            ? `Running a raw HTML check on ${lead.domain} showed Google tags loading ahead of gtag('consent','default')—a silent race condition Tag Assistant misses after clicking Accept.`
            : `I ran a live ConsentPulse HTML check on ${lead.domain} and logged: ${lead.topDiagnosticHook}.`;

    bodyCore = [
      `Hi ${greetingName} team,`,
      "",
      hookLine,
      "",
      `You can inspect your live report and copy the exact <head> snippet here (zero signup needed):`,
      `${lead.preScanUrl}`,
      "",
      hasTracking
        ? `For teams managing client sites, ConsentPulse gives you a 14-day free trial (5 domains, zero card required), then flat $69/mo for 25 domains with unlimited subpages.`
        : `For teams managing client sites, ConsentPulse gives you a 14-day free trial (5 domains, zero card required), then $69/mo flat across 25 domains with GPC & Consent Mode v2 monitoring.`,
    ];
  } else if (touch === 2) {
    bodyCore = [
      `Hi ${greetingName} team,`,
      "",
      `Quick follow-up (Day +3) on the automated HTML check for ${lead.domain}:`,
      `${lead.topDiagnosticHook}`,
      "",
      `Even when consent is configured once, routine theme updates, WordPress plugins, or GTM changes frequently reorder <head> scripts without alert.`,
      `Start a 14-day free trial with your pre-scanned report here: ${lead.preScanUrl}`,
      "",
      `We also ship optional free WordPress Guard & GitHub PR integrations (${APP_URL}/integrations) if you want deploy-time regression checks.`,
    ];
  } else {
    bodyCore = [
      `Hi ${greetingName} team,`,
      "",
      `Final quick note on ${lead.domain} so I don't crowd your inbox.`,
      "",
      isExpensiveCmp
        ? `If you want to cut ${lead.cmpDetected} per-domain overages while keeping automated Consent Mode v2 + pre-consent alerts across 25 client domains, test ConsentPulse free for 14 days (then $69/mo flat, 30-day unconditional guarantee).`
        : `Whenever your team wants automated daily Consent Mode v2 script-order & pixel leak monitoring (14-day free trial for 5 domains, then $69/mo flat for 25 domains), your audit page is here:`,
      `${lead.preScanUrl}`,
    ];
  }

  const text = [
    ...bodyCore,
    "",
    `Best,`,
    senderName,
    "",
    `---`,
    `If you do not want follow-ups, reply "STOP" and your domain will be suppressed immediately.`,
  ].join("\n");

  return { subject, text };
}

async function readJsonArray<T>(filePath: string): Promise<T[]> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

async function main() {
  const { dryRun, warmupDay } = parseCliArgs();
  const dailyCap = getWarmupDailyCap(warmupDay);
  const nowMs = Date.now();
  const todayKey = new Date(nowMs).toISOString().slice(0, 10);

  const leadsPath = path.resolve(process.cwd(), "leads", "verified_leads_1000.json");
  const logPath = path.resolve(process.cwd(), "leads", "outreach_log.json");
  const optOutPath = path.resolve(process.cwd(), "leads", "opt_out_list.json");

  const leads = await readJsonArray<VerifiedLead>(leadsPath);
  if (leads.length === 0) {
    throw new Error("leads/verified_leads_1000.json is missing or empty. Run Gate 3 lead collector first.");
  }

  const logEntries = await readJsonArray<OutreachLogEntry>(logPath);
  const optOuts = new Set((await readJsonArray<string>(optOutPath)).map((s) => s.toLowerCase()));

  const sentTodayLive = logEntries.filter((e) => e.dateKey === todayKey && e.mode === "live").length;
  const remainingToday = Math.max(0, dailyCap - sentTodayLive);

  const batch = selectEligibleOutreachBatch(leads, logEntries, optOuts, nowMs, remainingToday);
  const senderName = process.env.SENDER_NAME || "ConsentPulse Audits";
  const senderEmail = process.env.SENDER_EMAIL || "audits@consentpulse.app";

  if (!dryRun) {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS || !process.env.SENDER_EMAIL) {
      throw new Error("Live outreach requires SMTP_HOST, SMTP_USER, SMTP_PASS, and SENDER_EMAIL.");
    }
    await verifySenderDomainDns(senderEmail, process.env.DKIM_SELECTOR || "default");
  }

  if (batch.length === 0) {
    console.log(`Daily warmup cap reached (${sentTodayLive}/${dailyCap}) or no leads ready for Touch 1/2/3.`);
    return;
  }

  if (dryRun) {
    const previews = batch.map(({ lead, touch }) => {
      const msg = buildPersonalizedOutreachEmail(lead, senderName, touch);
      if (!msg.text.includes('reply "STOP"')) {
        throw new Error(`Opt-out footer missing for ${lead.email}`);
      }
      if (!msg.text.includes("?url=")) {
        throw new Error(`Pre-scanned ?url= link missing for ${lead.email}`);
      }
      if (lead.hasTrackingScripts === false && msg.text.includes("(0/100)")) {
        throw new Error(`Deceptive 0/100 claim emitted for zero-tracker site ${lead.domain}`);
      }
      return {
        to: lead.email,
        companyName: lead.companyName,
        domain: lead.domain,
        touch,
        cmpDetected: lead.cmpDetected,
        hasTrackingScripts: lead.hasTrackingScripts ?? true,
        subject: msg.subject,
        preScanUrl: lead.preScanUrl,
        bodyPreview: msg.text,
      };
    });

    // Also render Touch 2 & Touch 3 preview samples on top lead so 3-touch copy stays verified in dry-run
    const sampleLead = batch[0].lead;
    const sequenceSample = {
      domain: sampleLead.domain,
      touch1Subject: buildPersonalizedOutreachEmail(sampleLead, senderName, 1).subject,
      touch2Day3Subject: buildPersonalizedOutreachEmail(sampleLead, senderName, 2).subject,
      touch3Day7Subject: buildPersonalizedOutreachEmail(sampleLead, senderName, 3).subject,
    };

    const dryOutPath = path.resolve(process.cwd(), "leads", "dry_run_preview.json");
    await writeTextAtomic(
      dryOutPath,
      JSON.stringify(
        {
          dryRun: true,
          warmupDay,
          dailyCap,
          sentTodayLive,
          batchCount: previews.length,
          sequenceSample,
          previews,
        },
        null,
        2,
      ),
    );
    console.log(
      `DRY-RUN VERIFIED (3-touch sequence ready): warmupDay=${warmupDay}, cap=${dailyCap}, batch=${previews.length} previews saved to leads/dry_run_preview.json`,
    );
    return;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number.parseInt(process.env.SMTP_PORT || "587", 10),
    secure: process.env.SMTP_PORT === "465",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const safeSenderName = senderName.replace(/[\r\n<>"]/g, "").trim() || "ConsentPulse Audits";
  const safeSenderEmail = senderEmail.replace(/[\r\n\s<>]/g, "").trim();

  for (const { lead, touch } of batch) {
    const safeRecipient = lead.email.replace(/[\r\n\s<>,;]/g, "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeRecipient)) {
      continue;
    }
    const msg = buildPersonalizedOutreachEmail(lead, safeSenderName, touch);
    await transporter.sendMail({
      from: `"${safeSenderName}" <${safeSenderEmail}>`,
      to: safeRecipient,
      subject: msg.subject.replace(/[\r\n]/g, " "),
      text: msg.text,
    });

    logEntries.push({
      email: lead.email,
      domain: lead.domain,
      touch,
      sentAt: new Date().toISOString(),
      dateKey: todayKey,
      subject: msg.subject,
      mode: "live",
    });

    await writeTextAtomic(logPath, JSON.stringify(logEntries, null, 2));
    // Human-paced spacing between SMTP messages
    await new Promise((r) => setTimeout(r, 1500));
  }

  console.log(`Live outreach completed: sent ${batch.length} emails across 3-touch sequence (warmup day ${warmupDay}, cap ${dailyCap}).`);
}

const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("automations/send-verified-outreach.ts");
if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
