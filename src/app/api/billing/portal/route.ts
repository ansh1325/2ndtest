import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { workspaces } from "@/db/schema";
import { getSessionContext } from "@/lib/auth";
import { createProviderPortalSession } from "@/lib/payment-providers";
import { assertSameOriginMutation, resolveTrustedAppOrigin } from "@/lib/security";

export async function POST(req: NextRequest) {
  const csrf = assertSameOriginMutation(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason }, { status: 403 });
  }

  const session = await getSessionContext(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const originCheck = resolveTrustedAppOrigin(req);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 400 });
  }

  await ensureSchemaReady();
  const ws = await db
    .select({ stripeCustomerId: workspaces.stripeCustomerId })
    .from(workspaces)
    .where(eq(workspaces.id, session.workspaceId))
    .limit(1);

  const customerId = ws[0]?.stripeCustomerId;
  if (!customerId) {
    return NextResponse.json(
      { error: "No active billing customer found for this workspace." },
      { status: 400 },
    );
  }

  try {
    const portal = await createProviderPortalSession(customerId, `${originCheck.origin}/dashboard`);
    return NextResponse.json({ url: portal.url, provider: portal.provider }, { status: 200 });
  } catch (err) {
    const typedErr = err as Error & { status?: number };
    return NextResponse.json(
      { error: typedErr.message || "Billing portal is not yet configured" },
      { status: typedErr.status ?? 502 },
    );
  }
}
