import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { adminGuard, failure } from "@/lib/api";
import { getStore } from "@/lib/store";
import { actorOf } from "@/lib/auth";
import { saveImageFile } from "@/lib/storage";
import { paymentConfigSchema } from "@/lib/validation/schemas";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const guard = await adminGuard(req, true);
  if ("response" in guard) return guard.response;
  try {
    const form = await req.formData();
    const store = getStore();
    const current = await store.getPaymentConfig();
    const parsed = paymentConfigSchema.safeParse({
      paymentInstructions: String(form.get("paymentInstructions") ?? current.paymentInstructions),
      qrisImageUrl: String(form.get("qrisImageUrl") ?? current.qrisImageUrl),
    });
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data QRIS tidak valid." }, { status: 400 });
    }

    const removeQris = String(form.get("removeQris") ?? "false") === "true";
    let qrisImageUrl = removeQris ? "" : parsed.data.qrisImageUrl || current.qrisImageUrl;
    const file = form.get("qris");
    if (file instanceof File && file.size > 0) {
      const stored = await saveImageFile(file, "qris", 5);
      qrisImageUrl = stored.url;
    }

    const config = await store.updatePaymentConfig(
      { qrisImageUrl, paymentInstructions: parsed.data.paymentInstructions },
      actorOf(guard.admin)
    );
    revalidatePath("/admin/qris");
    revalidatePath("/");
    return NextResponse.json({ ok: true, config });
  } catch (error) {
    return failure(error, "Gagal menyimpan QRIS.");
  }
}
