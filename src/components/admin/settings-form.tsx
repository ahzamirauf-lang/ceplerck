"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  BellRing,
  Clock3,
  KeyRound,
  MessageCircle,
  Save,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { AppSettings, OrderSession } from "@/types";

interface Props {
  settings: AppSettings;
  activeSession: OrderSession | null;
  whatsappConfigured: boolean;
}

export function SettingsForm({ settings, activeSession, whatsappConfigured }: Props) {
  const router = useRouter();
  const [form, setForm] = useState({
    ownerWhatsappNumbers: settings.ownerWhatsappNumbers,
    reservationMinutes: String(settings.reservationMinutes),
    paymentFollowupMinutes: String(settings.paymentFollowupMinutes),
    autoCloseOnFull: settings.autoCloseOnFull,
    defaultMinQuantity: String(settings.defaultMinQuantity),
    whatsappEnabled: settings.whatsappEnabled,
    maxProofSizeMb: String(settings.maxProofSizeMb),
    orderPrefix: settings.orderPrefix,
  });
  const [saving, setSaving] = useState(false);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerWhatsappNumbers: form.ownerWhatsappNumbers,
          reservationMinutes: Number(form.reservationMinutes),
          paymentFollowupMinutes: Number(form.paymentFollowupMinutes),
          autoCloseOnFull: form.autoCloseOnFull,
          defaultMinQuantity: Number(form.defaultMinQuantity),
          whatsappEnabled: form.whatsappEnabled,
          maxProofSizeMb: Number(form.maxProofSizeMb),
          orderPrefix: form.orderPrefix.toUpperCase(),
        }),
      });
      const json = (await res.json()) as { error?: string; settings?: AppSettings };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal menyimpan pengaturan.");
        return;
      }
      toast.success("Pengaturan berhasil disimpan.");
      if (json.settings) {
        setForm((prev) => ({
          ...prev,
          orderPrefix: json.settings!.orderPrefix,
          reservationMinutes: String(json.settings!.reservationMinutes),
          paymentFollowupMinutes: String(json.settings!.paymentFollowupMinutes),
        }));
      }
      router.refresh();
    } catch {
      toast.error("Tidak dapat menyimpan pengaturan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[minmax(0,1fr),340px]">
      <div className="space-y-5">
        <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft sm:p-6">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
            <Clock3 className="h-4 w-4 text-brand" /> Operasional pesanan
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="reservation-minutes">Batas waktu pembayaran (menit)</Label>
              <Input
                id="reservation-minutes"
                type="number"
                min={5}
                max={1440}
                value={form.reservationMinutes}
                onChange={(e) => set("reservationMinutes", e.target.value)}
                className="mt-1.5"
                required
              />
              <p className="mt-1 text-[10px] text-muted">Kuota dilepas otomatis bila customer tidak membayar sampai batas ini.</p>
            </div>
            <div>
              <Label htmlFor="followup-minutes">Jeda follow-up pembayaran (menit)</Label>
              <Input
                id="followup-minutes"
                type="number"
                min={5}
                max={1440}
                value={form.paymentFollowupMinutes}
                onChange={(e) => set("paymentFollowupMinutes", e.target.value)}
                className="mt-1.5"
                required
              />
              <p className="mt-1 text-[10px] text-muted">Waktu tunggu sebelum pengingat pembayaran dikirim.</p>
            </div>
            <div>
              <Label htmlFor="default-min-quantity">Minimum order default (bungkus)</Label>
              <Input
                id="default-min-quantity"
                type="number"
                min={1}
                max={50}
                value={form.defaultMinQuantity}
                onChange={(e) => set("defaultMinQuantity", e.target.value)}
                className="mt-1.5"
                required
              />
              <p className="mt-1 text-[10px] text-muted">Dipakai saat membuat sesi pickup baru.</p>
            </div>
            <div>
              <Label htmlFor="max-proof-size">Ukuran maksimal bukti bayar (MB)</Label>
              <Input
                id="max-proof-size"
                type="number"
                min={1}
                max={20}
                value={form.maxProofSizeMb}
                onChange={(e) => set("maxProofSizeMb", e.target.value)}
                className="mt-1.5"
                required
              />
              <p className="mt-1 text-[10px] text-muted">Berlaku untuk unggahan bukti transfer/QRIS.</p>
            </div>
            <div>
              <Label htmlFor="order-prefix">Prefix nomor pesanan</Label>
              <Input
                id="order-prefix"
                value={form.orderPrefix}
                onChange={(e) => set("orderPrefix", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                className="mt-1.5"
                maxLength={8}
                minLength={2}
                required
              />
              <p className="mt-1 text-[10px] text-muted">Contoh: CEP-20261205-0001. Huruf kapital dan angka.</p>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-3.5">
              <div>
                <p className="text-xs font-bold text-ink">Tutup otomatis saat kuota penuh</p>
                <p className="mt-0.5 text-[10px] text-muted">Berlaku untuk sesi baru.</p>
              </div>
              <Switch checked={form.autoCloseOnFull} onCheckedChange={(v) => set("autoCloseOnFull", v)} />
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft sm:p-6">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
            <MessageCircle className="h-4 w-4 text-brand" /> WhatsApp
          </p>
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-3.5">
              <div>
                <p className="text-xs font-bold text-ink">Aktifkan notifikasi WhatsApp</p>
                <p className="mt-0.5 text-[10px] text-muted">
                  {whatsappConfigured
                    ? "Cloud API terkonfigurasi. Pesan akan dikirim ke nomor asli."
                    : "Belum terkonfigurasi. Pesan hanya dicatat sebagai simulasi."}
                </p>
              </div>
              <Switch checked={form.whatsappEnabled} onCheckedChange={(v) => set("whatsappEnabled", v)} />
            </div>
            <div>
              <Label htmlFor="owner-numbers">Nomor WhatsApp owner</Label>
              <Input
                id="owner-numbers"
                value={form.ownerWhatsappNumbers}
                onChange={(e) => set("ownerWhatsappNumbers", e.target.value)}
                className="mt-1.5"
                maxLength={300}
                placeholder="6281234567890, 6289876543210"
              />
              <p className="mt-1 text-[10px] text-muted">
                Pisahkan dengan koma. Nomor ini menerima notifikasi pesanan baru dan bisa mengirim perintah bot.
              </p>
            </div>
          </div>
        </section>
      </div>

      <aside className="space-y-4">
        <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
          <p className="text-xs font-bold text-ink">Ringkasan</p>
          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Sesi aktif</dt>
              <dd className="text-right font-semibold text-ink">
                {activeSession ? activeSession.sessionDate : "Belum ada"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Prefix</dt>
              <dd className="font-mono font-semibold text-ink">{form.orderPrefix || "-"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Batas bayar</dt>
              <dd className="font-semibold text-ink">{form.reservationMinutes || "-"} menit</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">WhatsApp</dt>
              <dd className={form.whatsappEnabled ? "font-semibold text-success" : "font-semibold text-muted"}>
                {form.whatsappEnabled ? "Aktif" : "Nonaktif"}
              </dd>
            </div>
          </dl>
          <Button type="submit" className="mt-4 w-full" loading={saving}>
            {!saving && <Save className="h-4 w-4" />} Simpan pengaturan
          </Button>
        </section>

        <section className="rounded-3xl border border-warning/25 bg-warning/[0.06] p-4 text-[10px] leading-relaxed text-[#8A5A12]">
          <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
            <AlertCircle className="h-3.5 w-3.5" /> Perubahan sensitif
          </p>
          <p className="mt-2">
            Mengubah batas waktu tidak memperpanjang pesanan yang sudah berjalan. Snapshot harga dan QRIS pada pesanan lama tetap.
          </p>
        </section>

        <section className="rounded-2xl border border-black/[0.05] bg-white p-4">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-success" /> Keamanan
          </p>
          <ul className="mt-2 space-y-2 text-[10px] leading-relaxed text-muted">
            <li className="flex gap-1.5"><KeyRound className="mt-0.5 h-3 w-3 shrink-0 text-brand" /> Sesi admin ditandatangani HMAC dan kedaluwarsa otomatis.</li>
            <li className="flex gap-1.5"><Users className="mt-0.5 h-3 w-3 shrink-0 text-brand" /> Nomor owner hanya menerima perintah bot.</li>
            <li className="flex gap-1.5"><BellRing className="mt-0.5 h-3 w-3 shrink-0 text-brand" /> Setiap perubahan dicatat di activity log.</li>
          </ul>
        </section>
      </aside>
    </form>
  );
}
