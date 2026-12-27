import crypto from "node:crypto";
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { sessions, users, workspaceMembers, workspaces } from "@/db/schema";
import { resolveWorkspaceEntitlement, type WorkspaceSubscriptionState } from "./plans";
import { sha256Hex, signSessionToken, verifySignedSessionCookie } from "./security";

export const SESSION_COOKIE_NAME = "cp_session";
const SESSION_TTL_DAYS = 14;

export interface SessionContext {
  userId: string;
  email: string;
  name: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  plan: string;
  subscriptionStatus: WorkspaceSubscriptionState;
  trialEndsAt: string | null;
  trialActive: boolean;
  trialDaysRemaining: number;
  maxSites: number;
  whiteLabel: boolean;
  role: string;
  rawToken: string;
}

export function shouldUseSecureCookie(req?: NextRequest): boolean {
  if (process.env.NODE_ENV !== "production") return false;
  if (process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://")) return true;
  if (req) {
    const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase();
    if (proto === "https") return true;
    if (req.nextUrl.protocol === "https:") return true;
    const host = (req.headers.get("host") ?? "").toLowerCase();
    if (host.startsWith("localhost:") || host.startsWith("127.0.0.1:")) return false;
  }
  return true;
}

export async function createSessionCookieValue(userId: string): Promise<string> {
  await ensureSchemaReady();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await db.insert(sessions).values({
    userId,
    tokenHash,
    expiresAt,
  });

  return signSessionToken(rawToken);
}

export async function revokeSessionByCookie(cookieValue: string | undefined | null): Promise<void> {
  const rawToken = verifySignedSessionCookie(cookieValue);
  if (!rawToken) return;
  await ensureSchemaReady();
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.tokenHash, sha256Hex(rawToken)));
}

export async function getSessionContext(req?: NextRequest): Promise<SessionContext | null> {
  let cookieVal: string | undefined;
  if (req) {
    cookieVal = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  } else {
    const jar = await cookies();
    cookieVal = jar.get(SESSION_COOKIE_NAME)?.value;
  }

  const rawToken = verifySignedSessionCookie(cookieVal);
  if (!rawToken) return null;

  await ensureSchemaReady();
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();

  const sessionRows = await db
    .select({
      userId: users.id,
      email: users.email,
      name: users.name,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
      ),
    )
    .limit(1);

  const user = sessionRows[0];
  if (!user) return null;

  const memberships = await db
    .select({
      workspaceId: workspaces.id,
      workspaceName: workspaces.name,
      workspaceSlug: workspaces.slug,
      plan: workspaces.plan,
      subscriptionStatus: workspaces.subscriptionStatus,
      trialEndsAt: workspaces.trialEndsAt,
      maxSites: workspaces.maxSites,
      whiteLabel: workspaces.whiteLabel,
      role: workspaceMembers.role,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, user.userId))
    .orderBy(asc(workspaceMembers.createdAt))
    .limit(1);

  const ws = memberships[0];
  if (!ws) return null;

  const entitlement = resolveWorkspaceEntitlement({
    plan: ws.plan,
    subscriptionStatus: ws.subscriptionStatus,
    trialEndsAt: ws.trialEndsAt,
  });

  return {
    userId: user.userId,
    email: user.email,
    name: user.name,
    workspaceId: ws.workspaceId,
    workspaceName: ws.workspaceName,
    workspaceSlug: ws.workspaceSlug,
    plan: ws.plan,
    subscriptionStatus: entitlement.state,
    trialEndsAt: ws.trialEndsAt ? ws.trialEndsAt.toISOString() : null,
    trialActive: entitlement.active,
    trialDaysRemaining: entitlement.daysRemaining,
    maxSites: ws.maxSites,
    whiteLabel: ws.whiteLabel,
    role: ws.role,
    rawToken,
  };
}
