import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const PORT = 3000;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const PGLITE_DIR = path.resolve(process.cwd(), ".pglite-e2e");

function runCmd(cmd: string, args: string[], env: NodeJS.ProcessEnv): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: "inherit", env, shell: process.platform === "win32" });
    child.on("error", reject);
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

async function waitForHealth(timeoutMs = 30_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // keep polling briefly until server binds
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("Timed out waiting for Next.js production server /api/health");
}

async function main() {
  await fs.rm(PGLITE_DIR, { recursive: true, force: true });

  const testEnv: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "production",
    DATABASE_URL: "pglite://./.pglite-e2e",
    SESSION_SECRET: "gate2-e2e-session-secret-minimum-32-characters",
    CRON_SECRET: "pen-test-cron-secret-32chars-minimum",
    CI_INGEST_SECRET: "pen-test-ci-secret-32chars-minimum",
    STRIPE_WEBHOOK_SECRET: "whsec_pen_test_secret_32chars_min",
    CREEM_WEBHOOK_SECRET: "creem_pen_test_secret_32chars_min",
    DODO_PAYMENTS_WEBHOOK_KEY: "whsec_ZG9kb19wZW5fdGVzdF9zZWNyZXRfMzJjaGFyc19taW4=",
    E2E_BASE_URL: BASE_URL,
    PEN_BASE_URL: BASE_URL,
  };
  delete testEnv.NEXT_PUBLIC_APP_URL;

  const server = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    stdio: "inherit",
    env: testEnv,
    shell: process.platform === "win32",
  });

  try {
    await waitForHealth();
    console.log("Production server ready on http://127.0.0.1:3000");

    const penCode = await runCmd("npx", ["tsx", "scripts/penetration-audit.ts"], testEnv);
    if (penCode !== 0) {
      throw new Error(`Penetration audit exited with code ${penCode}`);
    }

    const e2eCode = await runCmd("npx", ["playwright", "test"], testEnv);
    if (e2eCode !== 0) {
      throw new Error(`Playwright E2E + Axe exited with code ${e2eCode}`);
    }

    console.log("GATE 2 LIVE SERVER PENETRATION + PLAYWRIGHT + AXE PASSED 100%!");
  } finally {
    if (process.platform === "win32" && server.pid) {
      await runCmd("taskkill", ["/PID", String(server.pid), "/T", "/F"], process.env).catch(() => {});
    } else {
      server.kill("SIGTERM");
    }
    await fs.rm(PGLITE_DIR, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
