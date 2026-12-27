import { NextRequest, NextResponse } from "next/server";
import { revokeSessionByCookie, SESSION_COOKIE_NAME, shouldUseSecureCookie } from "@/lib/auth";
import { assertSameOriginMutation } from "@/lib/security";

export async function POST(req: NextRequest) {
  const csrf = assertSameOriginMutation(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason }, { status: 403 });
  }

  const cookieVal = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  await revokeSessionByCookie(cookieVal);

  const res = NextResponse.json({ ok: true }, { status: 200 });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    maxAge: 0,
  });

  return res;
}
