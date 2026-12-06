import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { adminGuard, failure } from "@/lib/api";
import { actorOf } from "@/lib/auth";
import { advanceOrderStatus, cancelOrder } from "@/lib/orders/service";
import { z } from "zod";

export const runtime = "nodejs";

const bulkSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
  action: z.enum(["PREPARING", "READY_FOR_PICKUP", "COMPLETED", "CANCEL"]),
  reason: z.string().trim().max(300).optional(),
});

export async function POST(req: NextRequest) {
  const guard = await adminGuard(req, true);
  if ("response" in guard) return guard.response;
  const json = await req.json().catch(() => null);
  const parsed = bulkSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  }

  const actor = actorOf(guard.admin);
  const results: Array<{ id: string; ok: boolean; error?: string }> = [];
  for (const id of parsed.data.ids) {
    try {
      if (parsed.data.action === "CANCEL") {
        await cancelOrder(id, actor, parsed.data.reason || "Dibatalkan massal oleh admin", { byOwner: true });
      } else {
        await advanceOrderStatus(id, parsed.data.action, actor);
      }
      results.push({ id, ok: true });
    } catch (error) {
      results.push({ id, ok: false, error: error instanceof Error ? error.message : "Gagal" });
    }
  }

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  const success = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  return NextResponse.json({ ok: true, success, failed, results });
}
