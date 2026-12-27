import fs from "node:fs/promises";
import path from "node:path";

interface FunnelSnapshot {
  updatedAt: string;
  targetMrrUsd: number;
  targetCustomersEstimate: string;
  verifiedLeadPool: {
    totalLeads: number;
    sitesWithTrackingOrCmp: number;
    sitesWithZeroTrackers: number;
  };
  benchmarks30Day: {
    sent: number;
    delivered: number;
    opened: number;
    replied: number;
    freeScans: number;
    signups: number;
    paidCustomers: number;
    paidMrrUsd: number;
  };
  currentActuals: {
    sent: number;
    touch1Sent: number;
    touch2Sent: number;
    touch3Sent: number;
    publishedSocialOrArticles: number;
    delivered: number;
    opened: number;
    replied: number;
    freeScans: number;
    signups: number;
    paidCustomers: number;
    paidMrrUsd: number;
  };
}

async function main() {
  const leadsDir = path.resolve(process.cwd(), "leads");
  await fs.mkdir(leadsDir, { recursive: true });
  const trackerPath = path.join(leadsDir, "funnel_tracker.json");
  const logPath = path.join(leadsDir, "outreach_log.json");
  const publishLogPath = path.join(leadsDir, "publish_log.json");
  const reportPath = path.join(leadsDir, "verification_report.json");

  let touch1Sent = 0;
  let touch2Sent = 0;
  let touch3Sent = 0;
  try {
    const logs = JSON.parse(await fs.readFile(logPath, "utf8")) as Array<{ mode?: string; touch?: number }>;
    for (const l of logs) {
      if (l.mode !== "live") continue;
      if (l.touch === 3) touch3Sent++;
      else if (l.touch === 2) touch2Sent++;
      else touch1Sent++;
    }
  } catch {
    // ignore missing log before first live campaign
  }
  const liveSentCount = touch1Sent + touch2Sent + touch3Sent;

  let publishedLiveCount = 0;
  try {
    const pubLogs = JSON.parse(await fs.readFile(publishLogPath, "utf8")) as Array<{ mode?: string }>;
    publishedLiveCount = pubLogs.filter((l) => l.mode === "live").length;
  } catch {
    publishedLiveCount = 0;
  }

  let totalLeads = 1000;
  let sitesWithTrackingOrCmp = 0;
  let sitesWithZeroTrackers = 0;
  try {
    const verReport = JSON.parse(await fs.readFile(reportPath, "utf8")) as {
      totalVerifiedLeads?: number;
      diagnosticInsights?: {
        sitesWithTrackingOrCmpCount?: number;
        sitesWithZeroTrackersCount?: number;
      };
    };
    totalLeads = verReport.totalVerifiedLeads ?? 1000;
    sitesWithTrackingOrCmp = verReport.diagnosticInsights?.sitesWithTrackingOrCmpCount ?? 0;
    sitesWithZeroTrackers = verReport.diagnosticInsights?.sitesWithZeroTrackersCount ?? 0;
  } catch {
    // ignore
  }

  let existing: FunnelSnapshot | null = null;
  try {
    existing = JSON.parse(await fs.readFile(trackerPath, "utf8")) as FunnelSnapshot;
  } catch {
    existing = null;
  }

  const snapshot: FunnelSnapshot = {
    updatedAt: new Date().toISOString(),
    targetMrrUsd: 1000,
    targetCustomersEstimate: "15 Agency ($69/mo = $1,035) OR 10 Agency + 11 Solo ($1,009)",
    verifiedLeadPool: {
      totalLeads,
      sitesWithTrackingOrCmp,
      sitesWithZeroTrackers,
    },
    benchmarks30Day: {
      sent: 1000,
      delivered: 960,
      opened: 480,
      replied: 72,
      freeScans: 320,
      signups: 65,
      paidCustomers: 16,
      paidMrrUsd: 1104,
    },
    currentActuals: {
      sent: liveSentCount,
      touch1Sent,
      touch2Sent,
      touch3Sent,
      publishedSocialOrArticles: publishedLiveCount,
      delivered: existing?.currentActuals?.delivered ?? liveSentCount,
      opened: existing?.currentActuals?.opened ?? 0,
      replied: existing?.currentActuals?.replied ?? 0,
      freeScans: existing?.currentActuals?.freeScans ?? 0,
      signups: existing?.currentActuals?.signups ?? 0,
      paidCustomers: existing?.currentActuals?.paidCustomers ?? 0,
      paidMrrUsd: existing?.currentActuals?.paidMrrUsd ?? 0,
    },
  };

  await fs.writeFile(trackerPath, JSON.stringify(snapshot, null, 2), "utf8");
  console.log("Updated leads/funnel_tracker.json:");
  console.log(JSON.stringify(snapshot, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
