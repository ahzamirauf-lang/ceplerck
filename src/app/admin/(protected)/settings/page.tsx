import Link from "next/link";
import { ArrowLeft, Settings2, ShieldCheck } from "lucide-react";
import { getStore } from "@/lib/store";
import { getDataMode, isWhatsAppConfigured } from "@/lib/env";
import { Badge } from "@/components/ui/badge";
import { SettingsForm } from "@/components/admin/settings-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pengaturan" };

export default async function AdminSettingsPage() {
  const store = getStore();
  const [settings, activeSession] = await Promise.all([
    store.getSettings(),
    store.getActiveSession(),
  ]);
  const mode = getDataMode();
  const whatsappConfigured = isWhatsAppConfigured();

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/admin" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">Pengaturan</h1>
            <Badge variant={mode === "supabase" ? "default" : "warning"}>
              {mode === "supabase" ? "Supabase" : "Local SQLite"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted">Atur operasional, batas pembayaran, dan notifikasi WhatsApp.</p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-2 text-[10px] font-semibold text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-success" /> Perubahan tercatat di activity log
        </div>
      </div>

      {!whatsappConfigured ? (
        <div className="flex items-start gap-3 rounded-2xl border border-warning/30 bg-warning/[0.08] p-4">
          <Settings2 className="mt-0.5 h-5 w-5 shrink-0 text-[#A96A0B]" />
          <div>
            <p className="text-sm font-bold text-ink">WhatsApp Cloud API belum dikonfigurasi</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Notifikasi tetap dicatat sebagai pesan simulasi. Isi <code className="rounded bg-white px-1">WHATSAPP_ACCESS_TOKEN</code>,{" "}
              <code className="rounded bg-white px-1">WHATSAPP_PHONE_NUMBER_ID</code>, dan{" "}
              <code className="rounded bg-white px-1">WHATSAPP_OWNER_NUMBER</code> untuk pengiriman nyata.
            </p>
          </div>
        </div>
      ) : null}

      <SettingsForm
        settings={settings}
        activeSession={activeSession}
        whatsappConfigured={whatsappConfigured}
      />
    </div>
  );
}
