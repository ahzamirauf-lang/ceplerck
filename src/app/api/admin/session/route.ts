import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminGuard, failure } from "@/lib/api";
import { getStore } from "@/lib/store";
import { actorOf } from "@/lib/auth";
import { sessionSchema } from "@/lib/validation/schemas";

export const runtime = "nodejs";

const actionSchema = z.object({
  action: z.enum(["create", "update", "open", "close", "activate"]),
  id: z.string().min(1).optional(),
  reason: z.string().max(200).optional(),
});

export async function POST(req: NextRequest) {
  const guard = await adminGuard(req, true);
  if ("response" in guard) return guard.response;
  const json = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = actionSchema.safeParse(json);
  if (!action.success) {
    return NextResponse.json({ error: "Aksi sesi tidak valid." }, { status: 400 });
  }

  try {
    const store = getStore();
    const actor = actorOf(guard.admin);
    const data = action.data;

    if (data.action === "create" || data.action === "update") {
      const parsed = sessionSchema.safeParse(json);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Data sesi tidak valid." },
          { status: 400 }
        );
      }
      if (data.action === "update" && !data.id) {
        return NextResponse.json({ error: "ID sesi wajib diisi." }, { status: 400 });
      }
      const input = {
        sessionDate: parsed.data.sessionDate,
        maxQuantity: parsed.data.maxQuantity,
        pickupStart: parsed.data.pickupStart,
        pickupEnd: parsed.data.pickupEnd,
        pickupLocation: parsed.data.pickupLocation,
        pickupFloor: parsed.data.pickupFloor,
        pickupNotes: parsed.data.pickupNotes,
        minQuantity: parsed.data.minQuantity,
        autoCloseOnFull: parsed.data.autoCloseOnFull,
        isOpen: parsed.data.isOpen,
      };
      const session =
        data.action === "create"
          ? await store.createSession(input, actor)
          : await store.updateSession(data.id!, input, actor);
      revalidatePath("/admin/pickup");
      revalidatePath("/");
      return NextResponse.json({ ok: true, session });
    }

    if (!data.id) {
      return NextResponse.json({ error: "ID sesi wajib diisi." }, { status: 400 });
    }

    if (data.action === "activate") {
      await store.setActiveSession(data.id, actor);
    } else {
      const session = await store.setSessionOpen(
        data.id,
        data.action === "open",
        data.action === "close" ? data.reason ?? "MANUAL" : null,
        actor
      );
      revalidatePath("/admin/pickup");
      revalidatePath("/");
      return NextResponse.json({ ok: true, session });
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/pickup");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error, "Gagal menyimpan sesi.");
  }
}
