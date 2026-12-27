import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isValidCorporateEmail } from "../../scripts/collect-and-verify-leads";
import {
  AtomicCheckpointStore,
  runWithInactivityWatchdog,
  touchHeartbeat,
} from "../../scripts/lib/evergreen-runner";
import {
  restoreValidatedCheckpoint,
  type CheckpointableLead,
  type LeadCollectorCheckpoint,
} from "../../scripts/lib/lead-checkpoint";

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

function makeValidLead(overrides: Partial<CheckpointableLead> = {}): CheckpointableLead {
  return {
    id: 1,
    companyName: "Northstar Digital",
    email: "hello@northstardigital.example",
    domain: "northstardigital.example",
    websiteUrl: "https://northstardigital.example",
    source: "wordpress_plugins",
    verificationTier: "mx_plus_http",
    mxHost: "mx.northstardigital.example",
    hasSpf: true,
    hasDmarc: true,
    httpStatus: 200,
    consentScore: 48,
    consentVerdict: "critical",
    cmpDetected: "Cookiebot",
    consentModeV2Present: false,
    consentOrderValid: false,
    preConsentTrackersCount: 1,
    topDiagnosticHook: "Runs Cookiebot",
    preScanUrl: "https://consentpulse.app/?url=https%3A%2F%2Fnorthstardigital.example#scanner",
    verifiedAt: "2026-12-26T08:00:00.000Z",
    ...overrides,
  };
}

describe("Evergreen Inactivity Watchdog & Atomic Checkpoint Store", () => {
  it("allows long-running healthy jobs past idleTimeoutMs when stdout heartbeats keep arriving", async () => {
    const res = await runWithInactivityWatchdog({
      command: process.execPath,
      args: [
        "-e",
        "console.log('boot'); let i=0; const t=setInterval(()=>{ console.log('tick', ++i); if(i>=12){ clearInterval(t); process.exit(0); } }, 100);",
      ],
      idleTimeoutMs: 800,
      onOutput: () => {},
    });

    expect(res.timedOutByInactivity).toBe(false);
    expect(res.exitCode).toBe(0);
    expect(res.elapsedMs).toBeGreaterThanOrEqual(900);
  });

  it("allows silent healthy jobs to continue when heartbeatFile is touched periodically", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "cp-hb-"));
    tempDirs.push(dir);
    const hbFile = path.join(dir, ".heartbeat");
    await touchHeartbeat(hbFile);

    const pinger = setInterval(() => {
      void touchHeartbeat(hbFile);
    }, 100);

    try {
      const res = await runWithInactivityWatchdog({
        command: process.execPath,
        args: ["-e", "setTimeout(() => process.exit(0), 1100);"],
        idleTimeoutMs: 700,
        heartbeatFile: hbFile,
        onOutput: () => {},
      });

      expect(res.timedOutByInactivity).toBe(false);
      expect(res.exitCode).toBe(0);
    } finally {
      clearInterval(pinger);
    }
  });

  it("terminates genuinely stalled/silent jobs after idleTimeoutMs of silence", async () => {
    const res = await runWithInactivityWatchdog({
      command: process.execPath,
      args: ["-e", "setInterval(() => {}, 10000);"],
      idleTimeoutMs: 300,
      onOutput: () => {},
    });

    expect(res.timedOutByInactivity).toBe(true);
    expect(res.exitCode).toBe(124);
  });

  it("saves, loads, and clears atomic checkpoints cleanly without corruption", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "cp-checkpoint-"));
    tempDirs.push(dir);
    const store = new AtomicCheckpointStore<{ verified: number; hosts: string[] }>(
      path.join(dir, "state.json"),
    );

    expect(await store.load()).toBeNull();
    await Promise.all([
      store.save({ verified: 25, hosts: ["a.com"] }),
      store.save({ verified: 50, hosts: ["a.com", "b.com"] }),
    ]);

    const loaded = await store.load();
    expect(loaded).toEqual({ verified: 50, hosts: ["a.com", "b.com"] });

    await store.clear();
    expect(await store.load()).toBeNull();
  });

  it("strictly validates restored lead checkpoints without degrading quality or duplicating domains", () => {
    const checkpoint: LeadCollectorCheckpoint = {
      version: 1,
      startedAtIso: "2026-12-26T08:00:00.000Z",
      verified: [
        makeValidLead({ id: 99 }),
        makeValidLead({
          email: "personal@gmail.com",
          domain: "gmail.com",
        }),
        makeValidLead({
          email: "badstatus@acme.example",
          domain: "acme.example",
          httpStatus: 403,
        }),
        makeValidLead({
          email: "nomx@nomx.example",
          domain: "nomx.example",
          mxHost: "",
        }),
        makeValidLead({
          id: 200,
          email: "duplicate@northstardigital.example",
          domain: "northstardigital.example",
        }),
        makeValidLead({
          email: "team@secondstudio.example",
          domain: "secondstudio.example",
          websiteUrl: "https://secondstudio.example",
          preScanUrl: "https://consentpulse.app/?url=https%3A%2F%2Fsecondstudio.example#scanner",
        }),
      ],
      processedDomains: ["already-checked.example"],
      stats: {
        candidatesGathered: 500,
        processed: 120,
        rejectedHttpFail: 30,
        rejectedParkedHtml: 1,
        rejectedNoEmail: 20,
        rejectedHygiene: 2,
        rejectedMxFail: 3,
        rejectedDuplicate: 1,
      },
      httpErrHist: { timeout: 10 },
    };

    const restored = restoreValidatedCheckpoint(checkpoint, isValidCorporateEmail);
    expect(restored.verified.length).toBe(2);
    expect(restored.droppedInvalidCount).toBe(4);
    expect(restored.verified[0].id).toBe(1);
    expect(restored.verified[1].id).toBe(2);
    expect(restored.verified[1].domain).toBe("secondstudio.example");
    expect(restored.seenDomains.has("northstardigital.example")).toBe(true);
    expect(restored.seenDomains.has("gmail.com")).toBe(false);
    expect(restored.processedDomains.has("already-checked.example")).toBe(true);
    expect(restored.stats.processed).toBe(120);
  });
});
