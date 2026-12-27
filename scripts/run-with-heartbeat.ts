/**
 * Evergreen Watchdog CLI: runs any child command and terminates only on true silence/stalls,
 * allowing healthy multi-minute jobs to finish without arbitrary wall-clock cutoffs.
 */
import { runWithInactivityWatchdog } from "./lib/evergreen-runner";

function parseArgs(argv: string[]) {
  let idleSec = 120;
  let heartbeatFile: string | undefined;
  let sepIdx = argv.indexOf("--");

  const flagArgs = sepIdx === -1 ? argv : argv.slice(0, sepIdx);
  for (const arg of flagArgs) {
    if (arg.startsWith("--idle-sec=")) {
      const n = Number.parseInt(arg.slice("--idle-sec=".length), 10);
      if (Number.isFinite(n) && n >= 5) idleSec = n;
    } else if (arg.startsWith("--heartbeat-file=")) {
      heartbeatFile = arg.slice("--heartbeat-file=".length).trim() || undefined;
    }
  }

  if (sepIdx === -1) {
    sepIdx = flagArgs.findIndex((a) => !a.startsWith("--"));
  } else {
    sepIdx += 1;
  }

  const cmdParts = sepIdx >= 0 ? argv.slice(sepIdx) : [];
  if (cmdParts.length === 0) {
    throw new Error(
      "Usage: tsx scripts/run-with-heartbeat.ts [--idle-sec=120] [--heartbeat-file=path] -- <command> [args...]",
    );
  }

  return {
    idleTimeoutMs: idleSec * 1000,
    heartbeatFile,
    command: cmdParts[0],
    args: cmdParts.slice(1),
  };
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  const result = await runWithInactivityWatchdog({
    command: parsed.command,
    args: parsed.args,
    idleTimeoutMs: parsed.idleTimeoutMs,
    heartbeatFile: parsed.heartbeatFile,
  });

  if (result.timedOutByInactivity) {
    console.error(
      `[evergreen-watchdog] Terminated hung command after ${Math.round(parsed.idleTimeoutMs / 1000)}s of zero output/heartbeat.`,
    );
    process.exit(124);
  }

  process.exit(result.exitCode);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

