import { PGlite } from "@electric-sql/pglite";
import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { Pool as PgPool } from "pg";
import ws from "ws";
import * as schema from "./schema";

export type DbMode = "neon" | "tcp" | "pglite";

export interface ResolvedDbConfig {
  mode: DbMode;
  url: string;
}

export function resolveDbConfig(env: Record<string, string | undefined> = process.env): ResolvedDbConfig {
  const rawUrl = (env.DATABASE_URL ?? "").trim();
  const nodeEnv = env.NODE_ENV ?? "development";
  const driverOverride = (env.DB_DRIVER ?? "auto").trim().toLowerCase();

  if (!rawUrl) {
    if (nodeEnv === "production") {
      throw new Error("DATABASE_URL is required in production (fail-closed policy)");
    }
    const localPath = env.PGLITE_DATA_DIR || (env.VITEST ? "memory://" : "./.pglite-data");
    return { mode: "pglite", url: localPath };
  }

  if (rawUrl.startsWith("pglite://")) {
    const sub = rawUrl.slice("pglite://".length).trim();
    return { mode: "pglite", url: sub === "memory" ? "memory://" : sub || "./.pglite-data" };
  }

  if (driverOverride === "tcp") {
    return { mode: "tcp", url: rawUrl };
  }
  if (driverOverride === "neon") {
    return { mode: "neon", url: rawUrl };
  }

  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const isLocalTcp =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "postgres" ||
      host === "db" ||
      host.endsWith(".internal");
    if (isLocalTcp) {
      return { mode: "tcp", url: rawUrl };
    }
  } catch {
    return { mode: "tcp", url: rawUrl };
  }

  return { mode: "neon", url: rawUrl };
}

type NeonDrizzle = ReturnType<typeof drizzleNeon<typeof schema>>;
type NodePgDrizzle = ReturnType<typeof drizzleNodePg<typeof schema>>;
type PgliteDrizzle = ReturnType<typeof drizzlePglite<typeof schema>>;
export type AppDatabase = PgliteDrizzle;

interface GlobalDbState {
  instance?: AppDatabase;
  pgliteClient?: PGlite;
  pgPool?: PgPool | NeonPool;
  configKey?: string;
}

const globalForDb = globalThis as unknown as { __consentPulseDbState?: GlobalDbState };

function getDbState(): GlobalDbState {
  if (!globalForDb.__consentPulseDbState) {
    globalForDb.__consentPulseDbState = {};
  }
  return globalForDb.__consentPulseDbState;
}

export function getDb(): AppDatabase {
  const cfg = resolveDbConfig();
  const state = getDbState();
  const key = `${cfg.mode}:${cfg.url}`;

  if (state.instance && state.configKey === key) {
    return state.instance;
  }

  let dbInstance: NeonDrizzle | NodePgDrizzle | PgliteDrizzle;

  if (cfg.mode === "pglite") {
    const client = new PGlite(cfg.url === "memory://" ? undefined : cfg.url);
    state.pgliteClient = client;
    dbInstance = drizzlePglite(client, { schema });
  } else if (cfg.mode === "tcp") {
    const pool = new PgPool({ connectionString: cfg.url, max: 10 });
    state.pgPool = pool;
    dbInstance = drizzleNodePg(pool, { schema });
  } else {
    neonConfig.webSocketConstructor = ws;
    const pool = new NeonPool({ connectionString: cfg.url });
    state.pgPool = pool;
    dbInstance = drizzleNeon(pool, { schema });
  }

  state.instance = dbInstance as unknown as AppDatabase;
  state.configKey = key;
  return state.instance;
}

export async function resetDbForTests(): Promise<void> {
  const state = getDbState();
  if (state.pgliteClient) {
    await state.pgliteClient.close();
  }
  if (state.pgPool) {
    await state.pgPool.end();
  }
  globalForDb.__consentPulseDbState = {};
}

export const db: AppDatabase = new Proxy({} as AppDatabase, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
