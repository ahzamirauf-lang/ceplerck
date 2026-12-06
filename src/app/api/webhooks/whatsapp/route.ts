import { NextRequest, NextResponse } from "next/server";
import { after } from "next/server";
import { getWhatsAppConfig } from "@/lib/env";
import {
  processWhatsAppWebhook,
  verifyBridgeSecret,
  verifyMetaSignature,
  verifyWebhookToken,
} from "@/lib/whatsapp/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge") ?? "";
  if (mode === "subscribe" && verifyWebhookToken(token)) {
    return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const config = getWhatsAppConfig();
  const signature = req.headers.get("x-hub-signature-256");
  const bridgeSecret = req.headers.get("x-bridge-secret");

  if (config.transport === "baileys") {
    if (!verifyBridgeSecret(bridgeSecret)) {
      return new NextResponse("Unauthorized", { status: 401 });
    }
  } else if (config.appSecret) {
    if (!verifyMetaSignature(raw, signature, config.appSecret)) {
      return new NextResponse("Invalid signature", { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return new NextResponse("Webhook app secret not configured", { status: 503 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new NextResponse("Invalid JSON", { status: 400 });
  }

  after(async () => {
    try {
      await processWhatsAppWebhook(payload as Parameters<typeof processWhatsAppWebhook>[0]);
    } catch (error) {
      console.error("[whatsapp] webhook processing failed", error);
    }
  });

  return NextResponse.json({ received: true });
}
