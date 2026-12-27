import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { users } from "@/db/schema";
import { createSessionCookieValue, SESSION_COOKIE_NAME, shouldUseSecureCookie } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { assertSameOriginMutation, extractClientIp, verifyPassword } from "@/lib/security";

const LoginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export async function POST(req: NextRequest) {
  const csrf = assertSameOriginMutation(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason }, { status: 403 });
  }

  const clientIp = extractClientIp(req);
  const rl = await checkRateLimit(`login:${clientIp}`, 20, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many login attempts. Try again later." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 400 });
  }

  await ensureSchemaReady();
  const normalizedEmail = parsed.data.email.toLowerCase();

  const found = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  const user = found[0];
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  const cookieValue = await createSessionCookieValue(user.id);
  const res = NextResponse.json(
    { user: { id: user.id, email: user.email, name: user.name } },
    { status: 200 },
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
