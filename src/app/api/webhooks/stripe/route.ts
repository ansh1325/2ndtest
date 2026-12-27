import { NextRequest, NextResponse } from "next/server";
import { processStripeWebhookEvent, type StripeEventPayload } from "@/lib/billing-service";
import { readBoundedTextBody, verifyStripeWebhookSignature } from "@/lib/security";

export async function POST(req: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json({ error: "STRIPE_WEBHOOK_SECRET is not configured" }, { status: 503 });
  }

  const bodyRead = await readBoundedTextBody(req);
  if (!bodyRead.ok) {
    return NextResponse.json({ error: bodyRead.error }, { status: bodyRead.status });
  }
  const rawBody = bodyRead.text;
  const sigHeader = req.headers.get("stripe-signature");

  const sigCheck = verifyStripeWebhookSignature(rawBody, sigHeader, webhookSecret, 300);
  if (!sigCheck.ok) {
    return NextResponse.json({ error: sigCheck.reason }, { status: 400 });
  }

  let event: StripeEventPayload;
  try {
    event = JSON.parse(rawBody) as StripeEventPayload;
  } catch {
    return NextResponse.json({ error: "Invalid webhook JSON payload" }, { status: 400 });
  }

  if (!event || typeof event.id !== "string" || typeof event.type !== "string") {
    return NextResponse.json({ error: "Missing event id or type" }, { status: 400 });
  }

  const outcome = await processStripeWebhookEvent(event);
  return NextResponse.json({ received: true, outcome }, { status: 200 });
}
