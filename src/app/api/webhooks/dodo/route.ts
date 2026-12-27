import { NextRequest, NextResponse } from "next/server";
import { processDodoWebhookEvent, type DodoWebhookPayload } from "@/lib/billing-service";
import { readBoundedTextBody, verifyStandardWebhookSignature } from "@/lib/security";

export async function POST(req: NextRequest) {
  const webhookSecret = process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim();
  if (!webhookSecret) {
    return NextResponse.json({ error: "DODO_PAYMENTS_WEBHOOK_KEY is not configured" }, { status: 503 });
  }

  const bodyRead = await readBoundedTextBody(req);
  if (!bodyRead.ok) {
    return NextResponse.json({ error: bodyRead.error }, { status: bodyRead.status });
  }
  const rawBody = bodyRead.text;
  const webhookId = req.headers.get("webhook-id");
  const webhookTimestamp = req.headers.get("webhook-timestamp");
  const webhookSignature = req.headers.get("webhook-signature");

  const sigCheck = verifyStandardWebhookSignature(
    rawBody,
    { webhookId, webhookTimestamp, webhookSignature },
    webhookSecret,
    300,
  );
  if (!sigCheck.ok) {
    return NextResponse.json({ error: sigCheck.reason }, { status: 400 });
  }

  let event: DodoWebhookPayload;
  try {
    event = JSON.parse(rawBody) as DodoWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid webhook JSON payload" }, { status: 400 });
  }

  if (!event || typeof event.type !== "string" || !webhookId) {
    return NextResponse.json({ error: "Missing webhook-id or event type" }, { status: 400 });
  }

  const outcome = await processDodoWebhookEvent(webhookId, event);
  return NextResponse.json({ received: true, outcome }, { status: 200 });
}
