import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { adminGuard, failure } from "@/lib/api";
import { getStore } from "@/lib/store";
import { actorOf } from "@/lib/auth";
import { settingsSchema } from "@/lib/validation/schemas";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const guard = await adminGuard(req, true);
  if ("response" in guard) return guard.response;
  const json = await req.json().catch(() => null);
  const parsed = settingsSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Pengaturan tidak valid." }, { status: 400 });
  }
  try {
    const store = getStore();
    const settings = await store.updateSettings(
      {
        ownerWhatsappNumbers: parsed.data.ownerWhatsappNumbers ?? "",
        reservationMinutes: parsed.data.reservationMinutes,
        paymentFollowupMinutes: parsed.data.paymentFollowupMinutes,
        autoCloseOnFull: parsed.data.autoCloseOnFull,
        defaultMinQuantity: parsed.data.defaultMinQuantity,
        whatsappEnabled: parsed.data.whatsappEnabled,
        maxProofSizeMb: parsed.data.maxProofSizeMb,
        orderPrefix: parsed.data.orderPrefix,
      },
      actorOf(guard.admin)
    );
    revalidatePath("/admin/settings");
    revalidatePath("/");
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    return failure(error, "Gagal menyimpan pengaturan.");
  }
}
