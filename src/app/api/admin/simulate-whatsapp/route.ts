import { NextRequest, NextResponse } from "next/server";
import { adminGuard, failure } from "@/lib/api";
import { simulateWhatsAppInbound } from "@/lib/whatsapp/webhook";
import { sendWhatsAppText } from "@/lib/whatsapp/client";
import { waSimulatorSchema } from "@/lib/validation/schemas";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const guard = await adminGuard(req, true);
  if ("response" in guard) return guard.response;
  const json = await req.json().catch(() => null);
  const parsed = waSimulatorSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  }
  try {
    const mode = (json as Record<string, unknown>)?.mode === "outbound" ? "outbound" : "inbound";
    if (mode === "outbound") {
      const result = await sendWhatsAppText(parsed.data.phoneNumber, parsed.data.text, {
        messageType: "admin_test",
      });
      return NextResponse.json({
        ok: true,
        simulated: result.simulated,
        messageId: result.messageId,
        error: result.error,
      });
    }
    await simulateWhatsAppInbound(parsed.data.phoneNumber, parsed.data.text);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error, "Simulator gagal.");
  }
}
