import Link from "next/link";
import { ArrowLeft, ExternalLink, QrCode, ShieldCheck } from "lucide-react";
import { getStore } from "@/lib/store";
import { getAppUrl } from "@/lib/env";
import { Badge } from "@/components/ui/badge";
import { QrisForm } from "@/components/admin/qris-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "QRIS & Pembayaran" };

export default async function AdminQrisPage() {
  const [config, overview] = await Promise.all([
    getStore().getPaymentConfig(),
    getStore().getPublicOverview(),
  ]);
  const available = Boolean(config.qrisImageUrl);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/admin" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">QRIS & Pembayaran</h1>
            <Badge variant={available ? "success" : "danger"}>{available ? "Tersedia" : "Belum tersedia"}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">Kelola gambar QRIS dan instruksi pembayaran manual.</p>
        </div>
        <Link
          href={`${getAppUrl()}/`}
          target="_blank"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-[11px] font-semibold text-ink transition hover:bg-surface"
        >
          <ExternalLink className="h-3.5 w-3.5 text-brand" /> Lihat toko
        </Link>
      </div>

      {!available ? (
        <div className="flex items-start gap-3 rounded-2xl border border-warning/30 bg-warning/[0.08] p-4">
          <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-[#A96A0B]" />
          <div>
            <p className="text-sm font-bold text-ink">QRIS belum diunggah</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Customer tidak bisa membuat pesanan baru sampai QRIS resmi GEPRRREK diunggah. Ini mencegah pembayaran ke QRIS yang salah.
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex items-start gap-2 rounded-2xl border border-brand/15 bg-brand/[0.04] p-4 text-[11px] leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        QRIS dan instruksi pembayaran disimpan sebagai snapshot pada setiap pesanan. {overview.stats.packagesReserved} bungkus saat ini sedang memakai konfigurasi pembayaran yang tersimpan.
      </div>

      <QrisForm config={config} />
    </div>
  );
}
