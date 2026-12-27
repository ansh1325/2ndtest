export interface CheckpointStats {
  candidatesGathered: number;
  processed: number;
  rejectedHttpFail: number;
  rejectedParkedHtml: number;
  rejectedNoEmail: number;
  rejectedHygiene: number;
  rejectedMxFail: number;
  rejectedDuplicate: number;
}

export interface CheckpointableLead {
  id: number;
  companyName: string;
  email: string;
  domain: string;
  websiteUrl: string;
  source: string;
  verificationTier: "mx_plus_http" | "smtp_verified";
  mxHost: string;
  hasSpf: boolean;
  hasDmarc: boolean;
  httpStatus: number;
  consentScore: number;
  consentVerdict: "pass" | "warn" | "critical";
  cmpDetected: string;
  consentModeV2Present: boolean;
  consentOrderValid: boolean;
  preConsentTrackersCount: number;
  hasTrackingScripts?: boolean;
  detectedTrackers?: string[];
  topDiagnosticHook: string;
  preScanUrl: string;
  verifiedAt: string;
}

export interface LeadCollectorCheckpoint {
  version: 1;
  startedAtIso: string;
  verified: CheckpointableLead[];
  processedDomains: string[];
  stats: CheckpointStats;
  httpErrHist: Record<string, number>;
}

/**
 * Validates and deduplicates restored checkpoint leads using the live verifier's email validator
 * so resuming after an interruption never lowers verification strictness or duplicates domains.
 */
export function restoreValidatedCheckpoint(
  raw: LeadCollectorCheckpoint | null,
  validateCorporateEmail: (email: string) => { email: string; domain: string } | null,
): {
  verified: CheckpointableLead[];
  seenEmails: Set<string>;
  seenDomains: Set<string>;
  processedDomains: Set<string>;
  stats: CheckpointStats;
  httpErrHist: Record<string, number>;
  droppedInvalidCount: number;
} {
  const verified: CheckpointableLead[] = [];
  const seenEmails = new Set<string>();
  const seenDomains = new Set<string>();
  const processedDomains = new Set<string>();
  const defaultStats: CheckpointStats = {
    candidatesGathered: 0,
    processed: 0,
    rejectedHttpFail: 0,
    rejectedParkedHtml: 0,
    rejectedNoEmail: 0,
    rejectedHygiene: 0,
    rejectedMxFail: 0,
    rejectedDuplicate: 0,
  };

  if (!raw || raw.version !== 1 || !Array.isArray(raw.verified)) {
    return {
      verified,
      seenEmails,
      seenDomains,
      processedDomains,
      stats: defaultStats,
      httpErrHist: {},
      droppedInvalidCount: 0,
    };
  }

  let droppedInvalidCount = 0;
  for (const item of raw.verified) {
    const parsedEmail = typeof item?.email === "string" ? validateCorporateEmail(item.email) : null;
    const cleanDomain = typeof item?.domain === "string" ? item.domain.trim().toLowerCase().replace(/^www\./, "") : "";
    const validTier = item?.verificationTier === "mx_plus_http" || item?.verificationTier === "smtp_verified";
    const validVerdict = item?.consentVerdict === "pass" || item?.consentVerdict === "warn" || item?.consentVerdict === "critical";
    const validScore = typeof item?.consentScore === "number" && item.consentScore >= 0 && item.consentScore <= 100;
    const validUrl = typeof item?.websiteUrl === "string" && /^https?:\/\//i.test(item.websiteUrl);
    const validPreScan = typeof item?.preScanUrl === "string" && item.preScanUrl.includes("?url=");

    if (
      !parsedEmail ||
      !cleanDomain ||
      item.httpStatus !== 200 ||
      !validTier ||
      !validVerdict ||
      !validScore ||
      !validUrl ||
      !validPreScan ||
      typeof item.mxHost !== "string" ||
      !item.mxHost.trim()
    ) {
      droppedInvalidCount++;
      continue;
    }

    if (seenEmails.has(parsedEmail.email) || seenDomains.has(cleanDomain)) {
      droppedInvalidCount++;
      continue;
    }

    seenEmails.add(parsedEmail.email);
    seenDomains.add(cleanDomain);
    processedDomains.add(cleanDomain);
    verified.push({
      ...item,
      id: verified.length + 1,
      email: parsedEmail.email,
      domain: cleanDomain,
    });
  }

  if (Array.isArray(raw.processedDomains)) {
    for (const d of raw.processedDomains) {
      if (typeof d === "string" && d.trim()) {
        processedDomains.add(d.trim().toLowerCase().replace(/^www\./, ""));
      }
    }
  }

  const stats: CheckpointStats = {
    candidatesGathered: Number(raw.stats?.candidatesGathered) || 0,
    processed: Number(raw.stats?.processed) || 0,
    rejectedHttpFail: Number(raw.stats?.rejectedHttpFail) || 0,
    rejectedParkedHtml: Number(raw.stats?.rejectedParkedHtml) || 0,
    rejectedNoEmail: Number(raw.stats?.rejectedNoEmail) || 0,
    rejectedHygiene: Number(raw.stats?.rejectedHygiene) || 0,
    rejectedMxFail: Number(raw.stats?.rejectedMxFail) || 0,
    rejectedDuplicate: Number(raw.stats?.rejectedDuplicate) || 0,
  };

  const httpErrHist: Record<string, number> =
    raw.httpErrHist && typeof raw.httpErrHist === "object" ? { ...raw.httpErrHist } : {};

  return {
    verified,
    seenEmails,
    seenDomains,
    processedDomains,
    stats,
    httpErrHist,
    droppedInvalidCount,
  };
}
