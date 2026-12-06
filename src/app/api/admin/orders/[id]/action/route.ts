import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { adminGuard, failure } from "@/lib/api";
import { getStore } from "@/lib/store";
import { actorOf } from "@/lib/auth";
import { z } from "zod";
import {
  advanceOrderStatus,
  approveOrderPayment,
  cancelOrder,
  rejectOrderPayment,
} from "@/lib/orders/service";

export const runtime = "nodejs";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("reject"), reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("review") }),
  z.object({
    action: z.literal("status"),
    status: z.enum(["PREPARING", "READY_FOR_PICKUP", "COMPLETED", "PAYMENT_CONFIRMED"]),
  }),
]);

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const guard = await adminGuard(req, true);
  if ("response" in guard) return guard.response;
  const { id } = await ctx.params;
  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Aksi tidak valid." }, { status: 400 });
  }

  try {
    const store = getStore();
    const actor = actorOf(guard.admin);
    let updated;
    if (parsed.data.action === "approve") updated = await approveOrderPayment(id, actor);
    else if (parsed.data.action === "reject") updated = await rejectOrderPayment(id, actor, parsed.data.reason);
    else if (parsed.data.action === "cancel")
      updated = await cancelOrder(id, actor, parsed.data.reason, { byOwner: true });
    else if (parsed.data.action === "review") updated = await store.markPaymentUnderReview(id, actor);
    else updated = await advanceOrderStatus(id, parsed.data.status, actor);

    revalidatePath("/admin");
    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${id}`);
    return NextResponse.json({
      ok: true,
      orderNumber: updated.orderNumber,
      paymentStatus: updated.paymentStatus,
      orderStatus: updated.orderStatus,
    });
  } catch (error) {
    return failure(error, "Aksi pesanan gagal.");
  }
}
