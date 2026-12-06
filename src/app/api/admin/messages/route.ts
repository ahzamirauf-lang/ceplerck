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

  const json = (await req.json().catch(() => null)) as {
    messages?: Record<string, unknown>;
    enabled?: Record<string, unknown>;
  } | null;
  if (!json || typeof json.messages !== "object" || json.messages === null) {
    return NextResponse.json({ error: "Data pesan tidak valid." }, { status: 400 });
  }

  const templates: Record<string, string> = {};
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
    templates[key] = value;
  }
  if (Object.keys(templates).length === 0) {
    return NextResponse.json({ error: "Tidak ada pesan yang dikirim." }, { status: 400 });
  }

  const enabledInput = (json.enabled ?? {}) as Record<string, unknown>;
  const enabled: Record<string, boolean> = {};
  for (const key of MESSAGE_KEYS) {
    enabled[key] = enabledInput[key] !== false;
  }

  try {
    const store = getStore();
    // Keys the admin did not send keep their current value.
    const current = await store.getMessageConfig();
    for (const key of MESSAGE_KEYS) {
      if (!(key in templates)) templates[key] = current.templates[key] ?? "";
      if (!(key in enabledInput)) enabled[key] = current.enabled[key] ?? true;
    }
    const config = await store.saveMessageTemplates({ templates, enabled }, actorOf(guard.admin));
    revalidatePath("/admin/messages");
    return NextResponse.json({ ok: true, config });
  } catch (error) {
    return failure(error, "Gagal menyimpan pesan bot.");
  }
}
