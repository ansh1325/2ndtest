/**
 * Evergreen Watchdog & Atomic Checkpoint Library: activity-based process supervision and crash-safe JSON persistence.
 */
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

export interface InactivityWatchdogOptions {
  command: string;
  args?: string[];
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  /** Maximum silence (zero stdout/stderr/heartbeat activity) before treating process as hung. */
  idleTimeoutMs: number;
  /** Optional heartbeat file path whose mtime resets the inactivity timer. */
  heartbeatFile?: string;
  /** Optional callback invoked when stdout/stderr data arrives. */
  onOutput?: (chunk: string, stream: "stdout" | "stderr") => void;
}

export interface InactivityWatchdogResult {
  exitCode: number;
  timedOutByInactivity: boolean;
  elapsedMs: number;
  lastActivityAgoMs: number;
}

/** Atomically write UTF-8 text to disk (temp file -> rename) so partial/corrupted files never occur. */
export async function writeTextAtomic(filePath: string, content: string): Promise<void> {
  const resolved = path.resolve(filePath);
  const dir = path.dirname(resolved);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${resolved}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}.tmp`;
  await fs.writeFile(tmpPath, content, "utf8");
  await fs.rename(tmpPath, resolved);
}

/** Touch a lightweight heartbeat file so silent background loops signal liveness cleanly. */
export async function touchHeartbeat(filePath: string | undefined): Promise<void> {
  if (!filePath) return;
  await writeTextAtomic(filePath, `${new Date().toISOString()}\n`).catch(() => {});
}

async function terminateProcessTree(pid: number | undefined): Promise<void> {
  if (!pid) return;
  if (process.platform === "win32") {
    await new Promise<void>((resolve) => {
      const killer = spawn("taskkill", ["/PID", String(pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
      killer.on("error", () => resolve());
      killer.on("exit", () => resolve());
    });
    return;
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      // process already exited
    }
  }
}

/**
 * Runs a child process under a pure inactivity/progress watchdog:
 * - Healthy tasks that emit output or update heartbeatFile can run indefinitely.
 * - Truly stalled/silent processes are terminated cleanly after `idleTimeoutMs` of zero progress.
 */
export async function runWithInactivityWatchdog(
  options: InactivityWatchdogOptions,
): Promise<InactivityWatchdogResult> {
  const startedAt = Date.now();
  let lastActivityAt = startedAt;
  let lastHeartbeatMtime = 0;
  let timedOutByInactivity = false;
  let settled = false;

  const needsShell =
    process.platform === "win32" &&
    !/\.exe$/i.test(options.command) &&
    !options.command.includes("\\") &&
    !options.command.includes("/");

  const spawnArgs = needsShell ? [] : (options.args ?? []);
  const spawnCmd =
    needsShell && (options.args?.length ?? 0) > 0
      ? [
          options.command,
          ...(options.args ?? []).map((a) => (a === "" || /[\s"&|<>^()]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)),
        ].join(" ")
      : options.command;

  const child = spawn(spawnCmd, spawnArgs, {
    cwd: options.cwd ?? process.cwd(),
    env: options.env ?? process.env,
    stdio: ["ignore", "pipe", "pipe"],
    shell: needsShell,
    detached: process.platform !== "win32",
  });

  const markActivity = () => {
    lastActivityAt = Date.now();
  };

  child.stdout?.on("data", (buf: Buffer) => {
    markActivity();
    const text = buf.toString("utf8");
    if (options.onOutput) {
      options.onOutput(text, "stdout");
    } else {
      process.stdout.write(text);
    }
  });

  child.stderr?.on("data", (buf: Buffer) => {
    markActivity();
    const text = buf.toString("utf8");
    if (options.onOutput) {
      options.onOutput(text, "stderr");
    } else {
      process.stderr.write(text);
    }
  });

  const checkIntervalMs = Math.max(50, Math.min(2000, Math.floor(options.idleTimeoutMs / 4)));
  const watchdogTimer = setInterval(async () => {
    if (settled) return;

    if (options.heartbeatFile) {
      try {
        const stat = await fs.stat(options.heartbeatFile);
        if (stat.mtimeMs > lastHeartbeatMtime) {
          lastHeartbeatMtime = stat.mtimeMs;
          markActivity();
        }
      } catch {
        // heartbeat file may not exist yet
      }
    }

    const silenceMs = Date.now() - lastActivityAt;
    if (silenceMs >= options.idleTimeoutMs && !timedOutByInactivity) {
      timedOutByInactivity = true;
      await terminateProcessTree(child.pid);
    }
  }, checkIntervalMs);
  watchdogTimer.unref?.();

  const exitCode = await new Promise<number>((resolve) => {
    child.on("error", () => {
      if (settled) return;
      settled = true;
      resolve(1);
    });
    child.on("exit", (code) => {
      if (settled) return;
      settled = true;
      resolve(code ?? (timedOutByInactivity ? 124 : 1));
    });
  });

  clearInterval(watchdogTimer);
  const now = Date.now();
  return {
    exitCode: timedOutByInactivity ? 124 : exitCode,
    timedOutByInactivity,
    elapsedMs: now - startedAt,
    lastActivityAgoMs: now - lastActivityAt,
  };
}

/**
 * Crash-safe atomic JSON checkpoint store (write temp file -> rename)
 * so interrupted multi-minute jobs resume cleanly without data corruption.
 */
export class AtomicCheckpointStore<T> {
  private readonly filePath: string;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(filePath: string) {
    this.filePath = path.resolve(filePath);
  }

  async load(): Promise<T | null> {
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async save(data: T): Promise<void> {
    const payload = JSON.stringify(data, null, 2);
    this.writeChain = this.writeChain.then(() => writeTextAtomic(this.filePath, payload));
    await this.writeChain;
  }

  async clear(): Promise<void> {
    await this.writeChain;
    await fs.rm(this.filePath, { force: true }).catch(() => {});
  }
}
