import { sql } from "drizzle-orm";
import { ensureSchemaReady } from "@/db/bootstrap";
import { db } from "@/db";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  const now = Date.now();
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (upstashUrl && upstashToken) {
    try {
      const response = await fetch(`${upstashUrl.replace(/\/$/, "")}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", `cp:rl:${key}`],
          ["PEXPIRE", `cp:rl:${key}`, String(windowMs), "NX"],
          ["PTTL", `cp:rl:${key}`],
        ]),
        signal: AbortSignal.timeout(2500),
      });

      if (response.ok) {
        const data = (await response.json()) as Array<{ result?: number }>;
        const count = Number(data?.[0]?.result ?? 1);
        const ttl = Number(data?.[2]?.result ?? windowMs);
        const resetAt = now + (ttl > 0 ? ttl : windowMs);
        return {
          allowed: count <= limit,
          remaining: Math.max(0, limit - count),
          resetAt,
        };
      }
    } catch {
      // Fall through cleanly to Postgres rate_limit_buckets if Upstash is unreachable
    }
  }

  await ensureSchemaReady();
  const nextReset = now + windowMs;
  const rows = await db.execute(sql`
    INSERT INTO rate_limit_buckets (bucket_key, count, reset_at)
    VALUES (${key}, 1, ${nextReset})
    ON CONFLICT (bucket_key) DO UPDATE SET
      count = CASE
        WHEN rate_limit_buckets.reset_at <= ${now} THEN 1
        ELSE rate_limit_buckets.count + 1
      END,
      reset_at = CASE
        WHEN rate_limit_buckets.reset_at <= ${now} THEN ${nextReset}
        ELSE rate_limit_buckets.reset_at
      END
    RETURNING count, reset_at
  `);

  const row = rows.rows[0] as { count?: number | string; reset_at?: number | string } | undefined;
  const count = Number(row?.count ?? 1);
  const resetAt = Number(row?.reset_at ?? nextReset);

  // Probabilistically prune expired buckets (~4% of writes) so rate_limit_buckets stays bounded.
  if (Math.random() < 0.04) {
    const staleBefore = now - 3_600_000;
    await db.execute(sql`DELETE FROM rate_limit_buckets WHERE reset_at < ${staleBefore}`).catch(() => {});
  }

  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    resetAt,
  };
}
