import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { saveImageFile } from "@/lib/storage";
import { attachPaymentProof } from "@/lib/orders/service";
import { clientIp, isSameOrigin, rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
  }
  const limit = rateLimit(`proof:${clientIp(req)}`, 20, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Terlalu banyak unggahan. Coba lagi nanti." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  try {
    const form = await req.formData();
    const orderNumber = String(form.get("orderNumber") ?? "").trim();
    const token = String(form.get("token") ?? "").trim();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File bukti pembayaran wajib diunggah." }, { status: 400 });
    }
    if (!orderNumber || !token) {
      return NextResponse.json({ error: "Link pembayaran tidak valid." }, { status: 400 });
    }

    const store = getStore();
    const order = await store.getOrderByNumber(orderNumber, token);
    if (!order) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan atau token tidak valid." }, { status: 403 });
    }
    if (order.paymentStatus === "PAID") {
      return NextResponse.json({ error: "Pesanan ini sudah lunas." }, { status: 409 });
    }
    if (order.orderStatus === "CANCELLED") {
      return NextResponse.json({ error: "Pesanan ini sudah dibatalkan." }, { status: 409 });
    }

    const settings = await store.getSettings();
    const stored = await saveImageFile(file, `proofs/${order.orderNumber}`, settings.maxProofSizeMb);
    const updated = await attachPaymentProof(order, stored.url);

    return NextResponse.json({
      ok: true,
      message: "Bukti pembayaran berhasil dikirim. Mohon tunggu verifikasi pembayaran.",
      paymentStatus: updated.paymentStatus,
      orderStatus: updated.orderStatus,
      fileUrl: stored.url,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload gagal." },
      { status: 400 }
    );
  }
}
