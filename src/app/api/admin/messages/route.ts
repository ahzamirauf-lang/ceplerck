import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { adminGuard, failure } from "@/lib/api";
import { getStore } from "@/lib/store";
import { actorOf } from "@/lib/auth";
import { MESSAGE_KEYS, MESSAGE_MAX_LENGTH, isMessageKey } from "@/lib/whatsapp/templates";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const guard = await adminGuard(req, true);
  if ("response" in guard) return guard.response;

  const json = (await req.json().catch(() => null)) as { messages?: Record<string, unknown> } | null;
  if (!json || typeof json.messages !== "object" || json.messages === null) {
    return NextResponse.json({ error: "Data pesan tidak valid." }, { status: 400 });
  }

  const input: Record<string, string> = {};
  for (const [key, value] of Object.entries(json.messages)) {
    if (!isMessageKey(key)) continue;
    if (typeof value !== "string") {
      return NextResponse.json({ error: `Pesan "${key}" harus berupa teks.` }, { status: 400 });
    }
    if (value.length > MESSAGE_MAX_LENGTH) {
      return NextResponse.json(
        { error: `Pesan "${key}" melebihi ${MESSAGE_MAX_LENGTH} karakter.` },
        { status: 400 }
      );
    }
    input[key] = value;
  }
  if (Object.keys(input).length === 0) {
    return NextResponse.json({ error: "Tidak ada pesan yang dikirim." }, { status: 400 });
  }

  try {
    const store = getStore();
    // Keys the admin did not send keep their current value.
    const current = await store.getMessageTemplates();
    for (const key of MESSAGE_KEYS) {
      if (!(key in input)) input[key] = current[key] ?? "";
    }
    const messages = await store.saveMessageTemplates(input, actorOf(guard.admin));
    revalidatePath("/admin/messages");
    return NextResponse.json({ ok: true, messages });
  } catch (error) {
    return failure(error, "Gagal menyimpan pesan bot.");
  }
}
