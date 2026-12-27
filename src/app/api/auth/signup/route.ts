import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { users, workspaceMembers, workspaces } from "@/db/schema";
import { createSessionCookieValue, SESSION_COOKIE_NAME, shouldUseSecureCookie } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { TRIAL_DAYS, TRIAL_MAX_SITES } from "@/lib/plans";
import { assertSameOriginMutation, extractClientIp, hashPassword } from "@/lib/security";
import { appendAuditLedgerTx } from "@/lib/workspace-service";

const SignupSchema = z.object({
  email: z.string().trim().email().max(254),
  name: z.string().trim().min(2).max(100),
  password: z.string().min(8).max(128),
  workspaceName: z.string().trim().min(2).max(100).optional(),
});

export async function POST(req: NextRequest) {
  const csrf = assertSameOriginMutation(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason }, { status: 403 });
  }

  const clientIp = extractClientIp(req);
  const rl = await checkRateLimit(`signup:${clientIp}`, 12, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many signup attempts. Try again later." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = SignupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please provide a valid email, name (2+ chars), and password (8+ chars)." },
      { status: 400 },
    );
  }

  await ensureSchemaReady();
  const normalizedEmail = parsed.data.email.toLowerCase();

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing[0]) {
    return NextResponse.json({ error: "An account with that email already exists." }, { status: 409 });
  }

  const passwordHash = hashPassword(parsed.data.password);
  const wsName = parsed.data.workspaceName || `${parsed.data.name}'s Workspace`;
  const wsSlugBase = wsName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32) || "workspace";
  const wsSlug = `${wsSlugBase}-${crypto.randomBytes(4).toString("hex")}`;

  const created = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        email: normalizedEmail,
        name: parsed.data.name,
        passwordHash,
      })
      .returning();

    const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 86_400_000);
    const [workspace] = await tx
      .insert(workspaces)
      .values({
        name: wsName,
        slug: wsSlug,
        plan: "free",
        subscriptionStatus: "trialing",
        trialEndsAt,
        maxSites: TRIAL_MAX_SITES,
        whiteLabel: false,
      })
      .returning();

    await tx.insert(workspaceMembers).values({
      workspaceId: workspace.id,
      userId: user.id,
      role: "owner",
    });

    await appendAuditLedgerTx(tx, workspace.id, "WORKSPACE_TRIAL_STARTED", {
      userId: user.id,
      plan: "free",
      trialDays: TRIAL_DAYS,
      maxSites: TRIAL_MAX_SITES,
      trialEndsAt: trialEndsAt.toISOString(),
    });

    return { user, workspace };
  });

  const cookieValue = await createSessionCookieValue(created.user.id);
  const res = NextResponse.json(
    {
      user: {
        id: created.user.id,
        email: created.user.email,
        name: created.user.name,
      },
      workspace: {
        id: created.workspace.id,
        name: created.workspace.name,
        plan: created.workspace.plan,
        subscriptionStatus: created.workspace.subscriptionStatus,
        trialEndsAt: created.workspace.trialEndsAt?.toISOString() ?? null,
        maxSites: created.workspace.maxSites,
      },
    },
    { status: 201 },
  );

  res.cookies.set(SESSION_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    maxAge: 14 * 24 * 60 * 60,
  });

  return res;
}
