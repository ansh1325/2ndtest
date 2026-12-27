import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { sites } from "@/db/schema";
import { getSessionContext } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { runLiveConsentScan } from "@/lib/scanner";
import { assertSameOriginMutation, extractClientIp, isValidUuid } from "@/lib/security";
import { ResponseTooLargeError, SsrfBlockedError, UnsupportedContentTypeError } from "@/lib/ssrf";
import { persistScanReport } from "@/lib/workspace-service";

const ScanInputSchema = z.object({
  url: z.string().trim().min(3).max(2048),
  siteId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const csrf = assertSameOriginMutation(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason }, { status: 403 });
  }

  const clientIp = extractClientIp(req);
  const rl = await checkRateLimit(`scan:${clientIp}`, 25, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before running more live diagnostics." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = ScanInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid target URL is required" }, { status: 400 });
  }

  const session = await getSessionContext(req);
  let verifiedSiteId: string | null = null;

  if (parsed.data.siteId !== undefined) {
    if (!session) {
      return NextResponse.json({ error: "Authentication required for site scan" }, { status: 401 });
    }
    if (!session.trialActive) {
      return NextResponse.json(
        {
          error: "Your 14-day free trial has ended. Activate a paid plan to resume continuous domain scans.",
          code: "TRIAL_EXPIRED",
        },
        { status: 402 },
      );
    }
    if (!isValidUuid(parsed.data.siteId)) {
      return NextResponse.json({ error: "Site not found" }, { status: 404 });
    }
    await ensureSchemaReady();
    const owned = await db
      .select({ id: sites.id })
      .from(sites)
      .where(and(eq(sites.id, parsed.data.siteId), eq(sites.workspaceId, session.workspaceId)))
      .limit(1);
    if (!owned[0]) {
      return NextResponse.json({ error: "Site not found" }, { status: 404 });
    }
    verifiedSiteId = owned[0].id;
  }

  try {
    const audit = await runLiveConsentScan(parsed.data.url);
    const saved = await persistScanReport({
      audit,
      workspaceId: session?.workspaceId ?? null,
      siteId: verifiedSiteId,
      source: "web",
    });

    return NextResponse.json(
      {
        reportSlug: saved.slug,
        reportId: saved.id,
        audit,
      },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof SsrfBlockedError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
    }
    if (err instanceof UnsupportedContentTypeError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    if (err instanceof ResponseTooLargeError) {
      return NextResponse.json({ error: err.message }, { status: 413 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to reach target domain" },
      { status: 502 },
    );
  }
}
