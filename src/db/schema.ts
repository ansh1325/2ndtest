import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  bigint,
} from "drizzle-orm/pg-core";

export interface AuditFinding {
  id: string;
  severity: "critical" | "warn" | "pass";
  category: "consent_mode_v2" | "script_order" | "pre_consent_leak" | "cmp" | "privacy_gpc" | "cookies";
  title: string;
  detail: string;
  remediation: string;
}

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const workspaces = pgTable("workspaces", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  plan: text("plan").notNull().default("free"),
  subscriptionStatus: text("subscription_status").notNull().default("trialing"),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  maxSites: integer("max_sites").notNull().default(5),
  whiteLabel: boolean("white_label").notNull().default(false),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const workspaceMembers = pgTable("workspace_members", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull().default("owner"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sites = pgTable("sites", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  url: text("url").notNull(),
  hostname: text("hostname").notNull(),
  cmpDetected: text("cmp_detected"),
  lastScore: integer("last_score"),
  lastStatus: text("last_status").notNull().default("pending"),
  lastScannedAt: timestamp("last_scanned_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const scanReports = pgTable("scan_reports", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  workspaceId: uuid("workspace_id").references(() => workspaces.id, {
    onDelete: "set null",
  }),
  siteId: uuid("site_id").references(() => sites.id, {
    onDelete: "cascade",
  }),
  targetUrl: text("target_url").notNull(),
  hostname: text("hostname").notNull(),
  score: integer("score").notNull(),
  verdict: text("verdict").notNull(),
  consentModeV2Present: boolean("consent_mode_v2_present").notNull(),
  consentOrderValid: boolean("consent_order_valid").notNull(),
  hasAdStorage: boolean("has_ad_storage").notNull(),
  hasAnalyticsStorage: boolean("has_analytics_storage").notNull(),
  hasAdUserData: boolean("has_ad_user_data").notNull(),
  hasAdPersonalization: boolean("has_ad_personalization").notNull(),
  hasWaitForUpdate: boolean("has_wait_for_update").notNull(),
  cmpDetected: text("cmp_detected").notNull(),
  preConsentTrackers: jsonb("pre_consent_trackers").$type<string[]>().notNull(),
  findings: jsonb("findings").$type<AuditFinding[]>().notNull(),
  gpcSupported: boolean("gpc_supported").notNull(),
  privacyPolicyUrl: text("privacy_policy_url"),
  insecureCookiesCount: integer("insecure_cookies_count").notNull().default(0),
  source: text("source").notNull().default("web"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const auditLedger = pgTable("audit_ledger", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  payloadJson: text("payload_json").notNull(),
  prevHash: text("prev_hash").notNull(),
  eventHash: text("event_hash").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const processedStripeEvents = pgTable("processed_stripe_events", {
  eventId: text("event_id").primaryKey(),
  eventType: text("event_type").notNull(),
  processedAt: timestamp("processed_at", { withTimezone: true }).defaultNow().notNull(),
});

export const rateLimitBuckets = pgTable("rate_limit_buckets", {
  bucketKey: text("bucket_key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: bigint("reset_at", { mode: "number" }).notNull(),
});
