import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ orderNumber: string }> }
) {
  const limit = rateLimit(`status:${clientIp(req)}`, 120, 10 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: "Terlalu banyak permintaan." }, { status: 429 });

  const { orderNumber } = await ctx.params;
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const store = getStore();
  await store.expireReservations().catch(() => 0);
  const order = await store.getOrderByNumber(orderNumber, token);
  if (!order) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });

  return NextResponse.json(
    {
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      quantity: order.quantity,
      totalPrice: order.totalPrice,
      paymentStatus: order.paymentStatus,
      orderStatus: order.orderStatus,
      reservationExpiresAt: order.reservationExpiresAt,
      paidAt: order.paidAt,
      cancellationReason: order.cancellationReason,
      checkedInAt: null,
      session: order.session
        ? {
            sessionDate: order.session.sessionDate,
            pickupStart: order.session.pickupStart,
            pickupEnd: order.session.pickupEnd,
            pickupLocation: order.session.pickupLocation,
            pickupFloor: order.session.pickupFloor,
            pickupNotes: order.session.pickupNotes,
          }
        : null,
      proofs: order.proofs.map((p) => ({
        fileUrl: p.fileUrl,
        uploadedAt: p.uploadedAt,
        verificationStatus: p.verificationStatus,
        rejectionReason: p.rejectionReason,
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
