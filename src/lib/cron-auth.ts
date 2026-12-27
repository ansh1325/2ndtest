import type { NextRequest } from "next/server";
import { timingSafeEqualString } from "./security";

export function verifySecretBearerHeader(
  req: NextRequest,
  envVarName: "CRON_SECRET" | "CI_INGEST_SECRET",
): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  const configuredSecret = process.env[envVarName]?.trim();
  if (!configuredSecret) {
    return { ok: false, status: 503, error: `${envVarName} is not configured (fail-closed)` };
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { ok: false, status: 401, error: "Missing Bearer authorization token" };
  }

  const provided = match[1].trim();
  if (!timingSafeEqualString(provided, configuredSecret)) {
    return { ok: false, status: 401, error: "Invalid authorization token" };
  }

  return { ok: true };
}
