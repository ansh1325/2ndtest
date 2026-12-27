import { sql } from "drizzle-orm";
import { db } from "./index";

const globalForBoot = globalThis as unknown as {
  __consentPulseSchemaPromise?: Promise<void>;
};

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE,
    name text NOT NULL,
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS workspaces (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    slug text NOT NULL UNIQUE,
    plan text NOT NULL DEFAULT 'free',
    subscription_status text NOT NULL DEFAULT 'trialing',
    trial_ends_at timestamptz,
    max_sites integer NOT NULL DEFAULT 5,
    white_label boolean NOT NULL DEFAULT false,
    stripe_customer_id text,
    stripe_subscription_id text,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS subscription_status text NOT NULL DEFAULT 'trialing';`,
  `ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz;`,
  `CREATE TABLE IF NOT EXISTS workspace_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role text NOT NULL DEFAULT 'owner',
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash text NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS sites (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name text NOT NULL,
    url text NOT NULL,
    hostname text NOT NULL,
    cmp_detected text,
    last_score integer,
    last_status text NOT NULL DEFAULT 'pending',
    last_scanned_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS scan_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE,
    workspace_id uuid REFERENCES workspaces(id) ON DELETE SET NULL,
    site_id uuid REFERENCES sites(id) ON DELETE CASCADE,
    target_url text NOT NULL,
    hostname text NOT NULL,
    score integer NOT NULL,
    verdict text NOT NULL,
    consent_mode_v2_present boolean NOT NULL,
    consent_order_valid boolean NOT NULL,
    has_ad_storage boolean NOT NULL,
    has_analytics_storage boolean NOT NULL,
    has_ad_user_data boolean NOT NULL,
    has_ad_personalization boolean NOT NULL,
    has_wait_for_update boolean NOT NULL,
    cmp_detected text NOT NULL,
    pre_consent_trackers jsonb NOT NULL,
    findings jsonb NOT NULL,
    gpc_supported boolean NOT NULL,
    privacy_policy_url text,
    insecure_cookies_count integer NOT NULL DEFAULT 0,
    source text NOT NULL DEFAULT 'web',
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS audit_ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    event_type text NOT NULL,
    payload_json text NOT NULL,
    prev_hash text NOT NULL,
    event_hash text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS processed_stripe_events (
    event_id text PRIMARY KEY,
    event_type text NOT NULL,
    processed_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS rate_limit_buckets (
    bucket_key text PRIMARY KEY,
    count integer NOT NULL,
    reset_at bigint NOT NULL
  );`,
];

export async function ensureSchemaReady(): Promise<void> {
  if (!globalForBoot.__consentPulseSchemaPromise) {
    globalForBoot.__consentPulseSchemaPromise = (async () => {
      for (const stmt of DDL_STATEMENTS) {
        await db.execute(sql.raw(stmt));
      }
    })().catch((err) => {
      globalForBoot.__consentPulseSchemaPromise = undefined;
      throw err;
    });
  }
  await globalForBoot.__consentPulseSchemaPromise;
}

export function resetSchemaBootstrapForTests(): void {
  globalForBoot.__consentPulseSchemaPromise = undefined;
}
