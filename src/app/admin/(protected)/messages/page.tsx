import Link from "next/link";
import { ArrowLeft, MessageSquareText, ShieldCheck } from "lucide-react";
import { getStore } from "@/lib/store";
import { isWhatsAppConfigured } from "@/lib/env";
import { MessagesForm } from "@/components/admin/messages-form";
import { DEFAULT_MESSAGES, MESSAGE_KEYS } from "@/lib/whatsapp/templates";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pesan Bot" };

export default async function AdminMessagesPage() {
  const store = getStore();
  const config = await store.getMessageConfig();
  // Normalise to the known keys so the form always has every field.
  const messages = Object.fromEntries(
    MESSAGE_KEYS.map((key) => [key, config.templates[key] ?? DEFAULT_MESSAGES[key]])
  ) as Record<(typeof MESSAGE_KEYS)[number], string>;
  const enabled = Object.fromEntries(
    MESSAGE_KEYS.map((key) => [key, config.enabled[key] ?? true])
  ) as Record<(typeof MESSAGE_KEYS)[number], boolean>;
  const whatsappConfigured = isWhatsAppConfigured();

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/admin" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
          </Link>
          <div className="mt-2 flex items-center gap-2">
            <MessageSquareText className="h-6 w-6 text-brand" />
            <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">Pesan Bot</h1>
          </div>
          <p className="mt-1 text-sm text-muted">
            Ubah teks pesan WhatsApp yang dikirim ke customer. Kosongkan untuk memakai teks bawaan.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-2 text-[10px] font-semibold text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-success" /> Perubahan tercatat di activity log
        </div>
      </div>

      {!whatsappConfigured ? (
        <div className="rounded-2xl border border-warning/30 bg-warning/[0.08] p-4 text-xs leading-relaxed text-[#8A5A12]">
          WhatsApp belum terkonfigurasi. Pesan tetap disimpan dan dipakai saat bot aktif.
        </div>
      ) : null}

      <MessagesForm initial={messages} initialEnabled={enabled} />
    </div>
  );
}
