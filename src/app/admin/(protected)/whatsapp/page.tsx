import Link from "next/link";
import { ArrowLeft, Link2, MessageCircle, QrCode, ShieldCheck } from "lucide-react";
import { getStore } from "@/lib/store";
import { getAppUrl, getWhatsAppConfig, isWhatsAppConfigured } from "@/lib/env";
import { normalizeWhatsApp } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { WhatsAppConsole } from "@/components/admin/whatsapp-console";

export const dynamic = "force-dynamic";
export const metadata = { title: "WhatsApp" };

export default async function AdminWhatsAppPage() {
  const store = getStore();
  const [messages, settings] = await Promise.all([
    store.listWhatsAppMessages(100),
    store.getSettings(),
  ]);

  const config = getWhatsAppConfig();
  const configured = isWhatsAppConfigured();
  const isBridge = config.transport === "baileys";
  const ownerNumbers = [
    ...config.ownerNumbers,
    ...settings.ownerWhatsappNumbers.split(","),
  ]
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => normalizeWhatsApp(v));

  const uniqueOwners = Array.from(new Set(ownerNumbers));
  const webhookUrl = `${getAppUrl()}/api/webhooks/whatsapp`;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/admin" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">WhatsApp</h1>
            <Badge variant={configured ? "success" : "warning"}>
              {isBridge ? (configured ? "WhatsApp Web" : "Bridge belum aktif") : configured ? "Cloud API" : "Simulasi"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted">
            {isBridge
              ? "Bridge WhatsApp Web (Baileys) — scan QR untuk menghubungkan nomor."
              : "Pantau notifikasi dan uji perintah bot owner."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isBridge ? (
            <a
              href={`${config.bridgeUrl}/qr`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-[11px] font-semibold text-ink transition hover:bg-surface"
            >
              <QrCode className="h-3.5 w-3.5 text-brand" /> Buka QR
            </a>
          ) : null}
          <Link
            href="/admin/settings"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-[11px] font-semibold text-ink transition hover:bg-surface"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-brand" /> Atur nomor owner
          </Link>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-soft lg:col-span-2">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            {isBridge ? <QrCode className="h-3.5 w-3.5 text-brand" /> : <Link2 className="h-3.5 w-3.5 text-brand" />}
            {isBridge ? "Bridge & QR" : "Webhook URL"}
          </p>
          {isBridge ? (
            <>
              <p className="mt-2 break-all rounded-xl bg-surface px-3 py-2 font-mono text-[11px] text-ink">
                {config.bridgeUrl}/qr
              </p>
              <p className="mt-2 text-[10px] leading-relaxed text-muted">
                Jalankan <code className="rounded bg-surface px-1">npm run wa:bridge</code>, buka halaman QR di atas,
                lalu scan dari WhatsApp → Perangkat Tertaut. Pesan masuk diteruskan ke{" "}
                <code className="break-all rounded bg-surface px-1">{webhookUrl}</code>. Pastikan{" "}
                <code className="rounded bg-surface px-1">BRIDGE_SECRET</code> sama dengan{" "}
                <code className="rounded bg-surface px-1">WHATSAPP_BRIDGE_SECRET</code>.
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 break-all rounded-xl bg-surface px-3 py-2 font-mono text-[11px] text-ink">{webhookUrl}</p>
              <p className="mt-2 text-[10px] leading-relaxed text-muted">
                Daftarkan URL ini di Meta Developer Console. Verifikasi memakai{" "}
                <code className="rounded bg-surface px-1">WHATSAPP_VERIFY_TOKEN</code>. Produksi wajib mengisi{" "}
                <code className="rounded bg-surface px-1">WHATSAPP_APP_SECRET</code> agar signature HMAC diverifikasi.
              </p>
            </>
          )}
        </div>
        <div className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-soft">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            <MessageCircle className="h-3.5 w-3.5 text-brand" /> Konfigurasi
          </p>
          <ul className="mt-2.5 space-y-1.5 text-[10px] leading-relaxed">
            {isBridge ? (
              <>
                <li className={config.bridgeUrl ? "text-success" : "text-muted"}>
                  {config.bridgeUrl ? "✓" : "○"} Bridge URL
                </li>
                <li className={config.bridgeSecret ? "text-success" : "text-muted"}>
                  {config.bridgeSecret ? "✓" : "○"} Bridge secret
                </li>
              </>
            ) : (
              <>
                <li className={config.accessToken ? "text-success" : "text-muted"}>
                  {config.accessToken ? "✓" : "○"} Access token
                </li>
                <li className={config.phoneNumberId ? "text-success" : "text-muted"}>
                  {config.phoneNumberId ? "✓" : "○"} Phone number ID
                </li>
                <li className={config.verifyToken ? "text-success" : "text-muted"}>
                  {config.verifyToken ? "✓" : "○"} Verify token
                </li>
                <li className={config.appSecret ? "text-success" : "text-muted"}>
                  {config.appSecret ? "✓" : "○"} App secret (signature)
                </li>
              </>
            )}
            <li className={uniqueOwners.length ? "text-success" : "text-danger"}>
              {uniqueOwners.length ? "✓" : "✕"} Nomor owner ({uniqueOwners.length})
            </li>
          </ul>
        </div>
      </div>

      <WhatsAppConsole
        messages={messages}
        configured={configured}
        whatsappEnabled={settings.whatsappEnabled}
        transport={config.transport}
        ownerNumbers={uniqueOwners}
        defaultPhone={uniqueOwners[0] ?? ""}
      />
    </div>
  );
}
