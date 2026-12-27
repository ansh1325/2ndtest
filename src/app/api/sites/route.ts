import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { sites } from "@/db/schema";
import { getSessionContext } from "@/lib/auth";
import { assertSameOriginMutation } from "@/lib/security";
import { SsrfBlockedError } from "@/lib/ssrf";
import {
  createMonitoredSiteAtomic,
  DuplicateSiteError,
  QuotaExceededError,
  TrialExpiredError,
} from "@/lib/workspace-service";

const CreateSiteSchema = z.object({
  name: z.string().trim().min(1).max(120),
  url: z.string().trim().min(3).max(2048),
});

export async function GET(req: NextRequest) {
  const session = await getSessionContext(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureSchemaReady();
  const rows = await db
    .select()
    .from(sites)
    .where(eq(sites.workspaceId, session.workspaceId))
    .orderBy(desc(sites.createdAt));

  return NextResponse.json({
    sites: rows,
    workspace: {
      id: session.workspaceId,
      name: session.workspaceName,
      plan: session.plan,
      subscriptionStatus: session.subscriptionStatus,
      trialEndsAt: session.trialEndsAt,
      trialActive: session.trialActive,
      trialDaysRemaining: session.trialDaysRemaining,
      maxSites: session.maxSites,
      whiteLabel: session.whiteLabel,
    },
  });
}

export async function POST(req: NextRequest) {
  const csrf = assertSameOriginMutation(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason }, { status: 403 });
  }

  const session = await getSessionContext(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = CreateSiteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Site name and valid URL are required" }, { status: 400 });
  }

  try {
    const site = await createMonitoredSiteAtomic({
      workspaceId: session.workspaceId,
      name: parsed.data.name,
      url: parsed.data.url,
    });
    return NextResponse.json({ site }, { status: 201 });
  } catch (err) {
    if (err instanceof TrialExpiredError) {
      return NextResponse.json({ error: err.message, code: "TRIAL_EXPIRED" }, { status: 402 });
    }
    if (err instanceof DuplicateSiteError) {
      return NextResponse.json({ error: err.message, code: "DUPLICATE_SITE" }, { status: 409 });
    }
    if (err instanceof QuotaExceededError) {
      return NextResponse.json({ error: err.message, code: "QUOTA_EXCEEDED" }, { status: 403 });
    }
    if (err instanceof SsrfBlockedError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create monitored domain" },
      { status: 500 },
    );
  }
}
