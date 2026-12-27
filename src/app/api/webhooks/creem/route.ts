import { NextRequest, NextResponse } from "next/server";
import { processCreemWebhookEvent, type CreemWebhookPayload } from "@/lib/billing-service";
import { readBoundedTextBody, verifyCreemWebhookSignature } from "@/lib/security";

export async function POST(req: NextRequest) {
  const webhookSecret = process.env.CREEM_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json({ error: "CREEM_WEBHOOK_SECRET is not configured" }, { status: 503 });
  }

  const bodyRead = await readBoundedTextBody(req);
  if (!bodyRead.ok) {
    return NextResponse.json({ error: bodyRead.error }, { status: bodyRead.status });
  }
  const rawBody = bodyRead.text;
  const sigHeader = req.headers.get("creem-signature");

  const sigCheck = verifyCreemWebhookSignature(rawBody, sigHeader, webhookSecret);
  if (!sigCheck.ok) {
    return NextResponse.json({ error: sigCheck.reason }, { status: 400 });
  }

  let event: CreemWebhookPayload;
  try {
    event = JSON.parse(rawBody) as CreemWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid webhook JSON payload" }, { status: 400 });
  }

  if (!event || typeof event.id !== "string" || typeof event.eventType !== "string") {
    return NextResponse.json({ error: "Missing Creem event id or eventType" }, { status: 400 });
  }

  const outcome = await processCreemWebhookEvent(event);
  return NextResponse.json({ received: true, outcome }, { status: 200 });
}
