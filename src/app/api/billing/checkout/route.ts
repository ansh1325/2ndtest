import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { createProviderCheckoutSession } from "@/lib/payment-providers";
import { assertSameOriginMutation, resolveTrustedAppOrigin } from "@/lib/security";

const CheckoutSchema = z.object({
  plan: z.enum(["solo", "agency", "scale"]),
});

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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = CheckoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid paid plan is required" }, { status: 400 });
  }

  try {
    const rawTrialDays = Number.parseInt(process.env.GATEWAY_TRIAL_DAYS || "0", 10);
    const trialPeriodDays = Number.isFinite(rawTrialDays) && rawTrialDays > 0 ? rawTrialDays : undefined;
    const result = await createProviderCheckoutSession({
      plan: parsed.data.plan,
      origin: originCheck.origin,
      workspaceId: session.workspaceId,
      userId: session.userId,
      email: session.email,
      name: session.name,
      trialPeriodDays,
    });
    return NextResponse.json({ url: result.url, provider: result.provider }, { status: 200 });
  } catch (err) {
    const typedErr = err as Error & { status?: number; requiredEnvVars?: string[] };
    const status = typedErr.status ?? 502;
    return NextResponse.json(
      {
        error: typedErr.message || "Unable to create checkout session",
        ...(typedErr.requiredEnvVars ? { requiredEnvVars: typedErr.requiredEnvVars } : {}),
      },
      { status },
    );
  }
}
