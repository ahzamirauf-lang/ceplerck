"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  QrCode,
  Save,
  ShieldAlert,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { PaymentConfig } from "@/types";

export function QrisForm({ config }: { config: PaymentConfig }) {
  const router = useRouter();
  const [instructions, setInstructions] = useState(config.paymentInstructions);
  const [imageUrl, setImageUrl] = useState(config.qrisImageUrl);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removeQris, setRemoveQris] = useState(false);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function chooseFile(next: File | null) {
    if (!next) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(next.type)) {
      toast.error("Gunakan JPG, PNG, atau WEBP.");
      return;
    }
    if (next.size > 5 * 1024 * 1024) {
      toast.error("Ukuran maksimal 5 MB.");
      return;
    }
    setFile(next);
    setPreview(URL.createObjectURL(next));
    setRemoveQris(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const form = new FormData();
      form.set("paymentInstructions", instructions);
      form.set("qrisImageUrl", imageUrl);
      form.set("removeQris", String(removeQris));
      if (file) form.set("qris", file);
      const res = await fetch("/api/admin/qris", { method: "POST", body: form });
      const json = (await res.json()) as { error?: string; config?: PaymentConfig };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal menyimpan QRIS.");
        return;
      }
      toast.success(removeQris ? "QRIS dihapus. Pesanan baru ditutup sampai QRIS baru diunggah." : "QRIS berhasil diperbarui.");
      if (json.config) {
        setImageUrl(json.config.qrisImageUrl);
        setInstructions(json.config.paymentInstructions);
      }
      setFile(null);
      setPreview(null);
      setRemoveQris(Boolean(json.config && !json.config.qrisImageUrl));
      router.refresh();
    } catch {
      toast.error("Tidak dapat menyimpan QRIS.");
    } finally {
      setSaving(false);
    }
  }

  const previewUrl = removeQris ? "" : preview ?? imageUrl;
  const available = Boolean(previewUrl);

  return (
    <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[minmax(0,1fr),360px]">
      <div className="space-y-5">
        <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
              <QrCode className="h-4 w-4 text-brand" /> Gambar QRIS
            </p>
            {available ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-success">
                <CheckCircle2 className="h-3.5 w-3.5" /> Siap menerima pembayaran
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-danger">
                <ShieldAlert className="h-3.5 w-3.5" /> Order ditutup
              </span>
            )}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-[220px,1fr]">
            <div className="overflow-hidden rounded-2xl border border-border bg-surface p-2">
              {previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewUrl} alt="QRIS GEPRRREK" className="aspect-square w-full rounded-xl bg-white object-contain" />
              ) : (
                <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-white text-muted">
                  <QrCode className="h-10 w-10" />
                  <span className="text-[10px] font-semibold">Belum ada QRIS</span>
                </div>
              )}
            </div>
            <div>
              <p className="text-xs leading-relaxed text-muted">
                Unggah gambar QRIS resmi GEPRRREK. Customer akan melihat gambar ini saat membayar. Gunakan QRIS statis yang mendukung nominal manual.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
                  <UploadCloud className="h-3.5 w-3.5" /> {available ? "Ganti QRIS" : "Unggah QRIS"}
                </Button>
                {previewUrl ? (
                  <Button asChild type="button" variant="ghost" size="sm">
                    <a href={previewUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" /> Buka gambar
                    </a>
                  </Button>
                ) : null}
              </div>
              {file ? <p className="mt-2 text-[10px] font-medium text-brand">{file.name}</p> : null}
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  chooseFile(e.target.files?.[0] ?? null);
                  e.target.value = "";
                }}
              />

              {!removeQris && (preview || imageUrl) ? (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <button type="button" className="mt-4 inline-flex items-center gap-1 text-[10px] font-semibold text-muted underline underline-offset-4 hover:text-danger">
                      <Trash2 className="h-3 w-3" /> Hapus QRIS aktif
                    </button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Hapus QRIS dari website?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Customer tidak bisa membuat pesanan baru sampai QRIS baru diunggah. Pesanan lama tetap memakai snapshot QRIS mereka.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Batal</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={(e) => {
                          e.preventDefault();
                          setRemoveQris(true);
                          setFile(null);
                          setPreview(null);
                        }}
                      >
                        Ya, hapus QRIS
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ) : null}

              {removeQris ? (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-danger/20 bg-danger/[0.05] p-3 text-[10px] leading-relaxed text-danger">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  QRIS akan dihapus saat kamu menekan Simpan. Pemesanan baru otomatis ditutup.
                  <button type="button" onClick={() => setRemoveQris(false)} className="ml-1 font-bold underline underline-offset-2">
                    Urungkan
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft sm:p-6">
          <Label htmlFor="instructions">Instruksi pembayaran</Label>
          <p className="mt-1 text-[11px] text-muted">Tampil di halaman pembayaran customer. Satu instruksi per baris.</p>
          <Textarea
            id="instructions"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="mt-3"
            rows={8}
            maxLength={2000}
            required
          />
          <p className="mt-1 text-right text-[10px] text-muted">{instructions.length}/2000 karakter</p>
        </section>
      </div>

      <aside className="space-y-4">
        <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
          <p className="text-xs font-bold text-ink">Snapshot & keamanan</p>
          <ul className="mt-3 space-y-2.5 text-[11px] leading-relaxed text-muted">
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" /> QRIS disalin ke setiap pesanan baru.</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" /> Mengganti QRIS tidak mengubah pesanan lama.</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" /> Verifikasi pembayaran tetap manual oleh admin.</li>
          </ul>
          <p className="mt-4 rounded-xl bg-warning/[0.07] p-3 text-[10px] leading-relaxed text-[#8A5A12]">
            Pastikan gambar QRIS bukan milik pribadi yang salah. Cek nama merchant sebelum menyimpan.
          </p>
          <Button type="submit" className="mt-4 w-full" loading={saving}>
            {!saving && <Save className="h-4 w-4" />} Simpan perubahan
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="mt-2 w-full"
            onClick={() => {
              setFile(null);
              setPreview(null);
              setRemoveQris(false);
              setImageUrl(config.qrisImageUrl);
              setInstructions(config.paymentInstructions);
            }}
          >
            Reset form
          </Button>
        </section>

        <div className="rounded-2xl border border-black/[0.05] bg-white p-4 text-[10px] leading-relaxed text-muted">
          Terakhir diperbarui {new Date(config.updatedAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}.
        </div>
      </aside>
    </form>
  );
}
