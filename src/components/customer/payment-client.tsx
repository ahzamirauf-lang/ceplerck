"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, ExternalLink, FileImage, MessageCircle, QrCode, ShieldCheck, Trash2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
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
import { FormCard, FormContainer, formButtonClass } from "@/components/customer/form-ui";
import { formatDateTime, formatRupiah, formatTime, pickupLabel } from "@/lib/format";
import type { OrderWithDetails, PaymentProof, PaymentStatus, OrderStatus } from "@/types";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/types";
import { cn } from "@/lib/utils";

interface LiveState {
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  reservationExpiresAt: string;
  proofs: PaymentProof[];
}

export function PaymentClient({
  order: initial,
  token,
  contactPhone,
  botWhatsappNumber,
}: {
  order: OrderWithDetails;
  token: string;
  contactPhone: string | null;
  botWhatsappNumber: string | null;
}) {
  const router = useRouter();
  const [live, setLive] = useState<LiveState>({
    paymentStatus: initial.paymentStatus,
    orderStatus: initial.orderStatus,
    reservationExpiresAt: initial.reservationExpiresAt,
    proofs: initial.proofs,
  });
  const [now, setNow] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const paid = live.paymentStatus === "PAID";
  const cancelled = live.orderStatus === "CANCELLED";
  const needsProof = !paid && !cancelled;
  const secondsLeft = useMemo(() => {
    if (now === null) return null;
    return Math.max(0, Math.floor((new Date(live.reservationExpiresAt).getTime() - now) / 1000));
  }, [now, live.reservationExpiresAt]);
  const expired = secondsLeft === 0 && !paid && !cancelled;
  const latestProof = live.proofs[0] ?? null;

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(initial.orderNumber)}/status?token=${encodeURIComponent(token)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = (await res.json()) as LiveState;
      setLive((prev) => {
        const changed = prev.paymentStatus !== data.paymentStatus || prev.orderStatus !== data.orderStatus;
        if (changed) {
          if (data.paymentStatus === "PAID") toast.success("Pembayaran terkonfirmasi. Pesanan sedang diproses.");
          if (data.orderStatus === "CANCELLED") toast.error("Pesanan dibatalkan.");
        }
        return {
          paymentStatus: data.paymentStatus,
          orderStatus: data.orderStatus,
          reservationExpiresAt: data.reservationExpiresAt,
          proofs: data.proofs ?? prev.proofs,
        };
      });
    } catch {
      // silent; page already shows last known state
    }
  }, [initial.orderNumber, token]);

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      if (document.visibilityState === "visible") void refreshStatus();
    }, 8_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshStatus();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshStatus]);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function chooseFile(next: File | null) {
    if (!next) return;
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(next.type)) {
      toast.error("Format harus JPG, PNG, atau WEBP.");
      return;
    }
    if (next.size > 5 * 1024 * 1024) {
      toast.error("Ukuran maksimal 5 MB.");
      return;
    }
    setFile(next);
  }

  async function upload() {
    if (!file) {
      toast.error("Pilih gambar bukti pembayaran terlebih dahulu.");
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.set("orderNumber", initial.orderNumber);
      form.set("token", token);
      form.set("file", file);
      const res = await fetch("/api/proof", { method: "POST", body: form });
      const json = (await res.json()) as { error?: string; message?: string; paymentStatus?: PaymentStatus; fileUrl?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Upload gagal.");
        return;
      }
      toast.success(json.message ?? "Bukti pembayaran terkirim.");
      setFile(null);
      setLive((prev) => ({
        ...prev,
        paymentStatus: json.paymentStatus ?? "PROOF_SUBMITTED",
        orderStatus: "PAYMENT_VERIFICATION",
        proofs: json.fileUrl
          ? [
              {
                id: `local-${Date.now()}`,
                orderId: initial.id,
                fileUrl: json.fileUrl,
                uploadedAt: new Date().toISOString(),
                verificationStatus: "PENDING",
                rejectionReason: null,
                verifiedBy: null,
                verifiedAt: null,
              },
              ...prev.proofs,
            ]
          : prev.proofs,
      }));
      router.refresh();
    } catch {
      toast.error("Tidak dapat mengunggah. Periksa koneksi lalu coba lagi.");
    } finally {
      setUploading(false);
    }
  }

  async function cancel() {
    setCancelling(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(initial.orderNumber)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, reason: reason || "Dibatalkan oleh customer" }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal membatalkan pesanan.");
        return;
      }
      setLive((prev) => ({ ...prev, orderStatus: "CANCELLED", paymentStatus: "EXPIRED" }));
      toast.success("Pesanan dibatalkan dan kuota dikembalikan.");
      router.refresh();
    } catch {
      toast.error("Gagal membatalkan pesanan.");
    } finally {
      setCancelling(false);
    }
  }

  const whatsappHref = contactPhone
    ? `https://wa.me/${contactPhone}?text=${encodeURIComponent(
        `Halo GEPRRREK, saya ingin bertanya tentang pesanan #${initial.orderNumber} (${initial.customerName}).`
      )}`
    : null;
  const statusHref = `/tracking/${encodeURIComponent(initial.orderNumber)}?token=${encodeURIComponent(token)}&confirmed=1`;

  const session = initial.session;
  const proofSent = live.paymentStatus === "PROOF_SUBMITTED" || live.paymentStatus === "UNDER_REVIEW";
  const title = paid
    ? "Pesanan sudah lunas"
    : cancelled
      ? "Pesanan dibatalkan"
      : proofSent
        ? "Bukti pembayaran terkirim"
        : "Pembayaran pesanan";
  const description = paid
    ? "Admin sudah mengonfirmasi pembayaran. Pesanan masuk ke dapur GEPRRREK."
    : cancelled
      ? "Slot pesanan sudah dikembalikan ke kuota. Kamu bisa memesan lagi jika masih tersedia."
      : proofSent
        ? "Bukti pembayaran sudah diterima. Klik konfirmasi untuk melihat halaman status pesanan."
        : "Scan QRIS, bayar sesuai total, lalu unggah bukti pembayaran.";

  return (
    <main>
      <FormContainer className="py-8 sm:py-10">
        <FormCard>
          <div className="p-5 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#5F6368]">Pesanan #{initial.orderNumber}</p>
                <h1 className="mt-1 text-[26px] font-normal leading-snug text-[#202124] sm:text-[30px]">
                  {title}
                </h1>
              </div>
              <CopyButton value={initial.orderNumber} label="Salin nomor" />
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#5F6368]">{description}</p>

            <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[#E8EAED] pt-5 text-sm">
              <div>
                <dt className="text-xs text-[#5F6368]">Total</dt>
                <dd className="mt-0.5 font-semibold">{formatRupiah(initial.totalPrice)}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#5F6368]">Jumlah</dt>
                <dd className="mt-0.5 font-medium">{initial.quantity} bungkus</dd>
              </div>
              <div>
                <dt className="text-xs text-[#5F6368]">Pembayaran</dt>
                <dd className="mt-0.5 font-medium">{PAYMENT_STATUS_LABELS[live.paymentStatus]}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#5F6368]">Status pesanan</dt>
                <dd className="mt-0.5 font-medium">{ORDER_STATUS_LABELS[live.orderStatus]}</dd>
              </div>
            </dl>

            {botWhatsappNumber && !cancelled && !expired ? (
              <a
                href={`https://wa.me/${botWhatsappNumber}?text=${encodeURIComponent(
                  `Halo GEPRRREK, saya baru buat pesanan #${initial.orderNumber}. Mohon kirim update pesanan ke WhatsApp ini.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 flex items-start gap-3 rounded-xl border border-[#25D366]/40 bg-[#E6F7EC] p-4 transition active:scale-[0.99]"
              >
                <MessageCircle className="mt-0.5 h-6 w-6 shrink-0 text-[#128C7E]" />
                <div className="flex-1">
                  <p className="text-sm font-bold text-[#0B6B5B]">
                    Chat bot WhatsApp dulu supaya kamu terima update
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#1F4E46]">
                    Kirim pesan singkat ke bot GEPRRREK. Setelah itu bot bisa mengirim status
                    pesanan, konfirmasi bayar, dan pengingat ambil ke WhatsApp kamu. Wajib sekali.
                  </p>
                  <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white">
                    Buka WhatsApp <ExternalLink className="h-3 w-3" />
                  </span>
                </div>
              </a>
            ) : null}

            {!paid && !cancelled && !expired && secondsLeft !== null ? (
              <p className="mt-5 rounded border border-[#FEEFC3] bg-[#FEF7E0] p-3 text-sm text-[#7A4F01]">
                Sisa waktu pembayaran:{" "}
                <span className={cn("font-mono font-semibold", secondsLeft < 300 && "text-[#C5221F]")}>
                  {formatCountdown(secondsLeft)}
                </span>
                . Unggah bukti sebelum waktu habis.
              </p>
            ) : null}

            {expired ? (
              <p className="mt-5 rounded border border-[#FAD2CF] bg-[#FCE8E6] p-3 text-sm leading-relaxed text-[#C5221F]">
                Batas waktu pembayaran sudah lewat. Status akan diperbarui otomatis. Jika kamu sudah
                membayar, hubungi admin melalui WhatsApp.
              </p>
            ) : null}

            {paid ? (
              <p className="mt-5 rounded border border-[#CEEAD6] bg-[#E6F4EA] p-3 text-sm leading-relaxed text-[#137333]">
                Pembayaran berhasil dikonfirmasi. Tunjukkan nomor pesanan saat mengambil pesanan.
              </p>
            ) : null}

            {!paid && !cancelled ? (
              <div className="mt-6 grid gap-4 border-t border-[#E8EAED] pt-5 sm:grid-cols-[190px,1fr]">
                <div>
                  <div className="rounded border border-[#DADCE0] p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={initial.qrisImageUrlSnapshot || "/brand/qris-placeholder.svg"}
                      alt="QRIS GEPRRREK"
                      className="aspect-square w-full rounded bg-white object-contain"
                    />
                  </div>
                  <p className="mt-1.5 flex items-center justify-center gap-1 text-[11px] text-[#5F6368]">
                    <QrCode className="h-3 w-3" /> QRIS statis
                  </p>
                </div>
                <div>
                  <p className="text-sm font-medium text-[#202124]">Instruksi pembayaran</p>
                  <div className="mt-2 space-y-1 text-xs leading-relaxed text-[#5F6368]">
                    {initial.paymentInstructionsSnapshot
                      .split("\n")
                      .filter(Boolean)
                      .map((line, i) => (
                        <p key={i}>{line}</p>
                      ))}
                  </div>
                  <p className="mt-3 rounded border border-[#FEEFC3] bg-[#FEF7E0] p-2.5 text-xs leading-relaxed text-[#7A4F01]">
                    QRIS statis tidak mengisi nominal otomatis. Masukkan tepat{" "}
                    <strong>{formatRupiah(initial.totalPrice)}</strong>.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <CopyButton value={String(initial.totalPrice)} label={`Salin nominal ${formatRupiah(initial.totalPrice)}`} />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded shadow-none"
                      onClick={() => window.open(initial.qrisImageUrlSnapshot || "/brand/qris-placeholder.svg", "_blank")}
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Buka QRIS
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}

            {needsProof ? (
              <div className="mt-6 border-t border-[#E8EAED] pt-5">
                <p className="text-sm font-medium text-[#202124]">Bukti pembayaran</p>
                <p className="mt-0.5 text-xs text-[#5F6368]">
                  JPG, PNG, atau WEBP · maksimal 5 MB. Admin memverifikasi manual.
                </p>

                {latestProof && !file ? (
                  <div className="mt-3 flex items-center gap-3 rounded border border-[#DADCE0] p-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={latestProof.fileUrl}
                      alt="Bukti pembayaran terakhir"
                      className="h-14 w-14 rounded object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#202124]">
                        {latestProof.verificationStatus === "PENDING"
                          ? "Menunggu verifikasi admin"
                          : latestProof.verificationStatus === "APPROVED"
                            ? "Bukti disetujui"
                            : "Bukti ditolak"}
                      </p>
                      <p className="text-[11px] text-[#5F6368]">
                        Diunggah {formatDateTime(latestProof.uploadedAt)}
                      </p>
                      {latestProof.rejectionReason ? (
                        <p className="mt-1 text-[11px] text-[#C5221F]">
                          Alasan: {latestProof.rejectionReason}
                        </p>
                      ) : null}
                    </div>
                    <Button variant="outline" size="sm" className="rounded shadow-none" onClick={() => inputRef.current?.click()}>
                      Ganti
                    </Button>
                  </div>
                ) : null}

                {latestProof && !file && latestProof.verificationStatus === "PENDING" ? (
                  <div className="mt-3 rounded border border-[#CEEAD6] bg-[#E6F4EA] p-4">
                    <p className="flex items-center gap-1.5 text-sm font-medium text-[#137333]">
                      <CheckCircle2 className="h-4 w-4" /> Bukti pembayaran sudah dikirim
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#137333]/85">
                      Tekan konfirmasi untuk melihat halaman status pesanan. Admin akan memverifikasi
                      pembayaranmu.
                    </p>
                    <Button
                      type="button"
                      onClick={() => router.push(statusHref)}
                      className={cn(formButtonClass, "mt-3 h-10 px-5 text-sm")}
                    >
                      Konfirmasi pembayaran
                    </Button>
                  </div>
                ) : null}

                {!file ? (
                  latestProof ? null : (
                    <button
                      type="button"
                      onClick={() => inputRef.current?.click()}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        chooseFile(e.dataTransfer.files?.[0] ?? null);
                      }}
                      className="mt-3 flex w-full flex-col items-center justify-center gap-1.5 rounded border border-dashed border-[#DADCE0] bg-[#F8F9FA] px-4 py-6 text-center transition hover:border-brand hover:bg-[#F1EEFB]"
                    >
                      <UploadCloud className="h-5 w-5 text-brand" />
                      <span className="text-sm font-medium text-[#202124]">Pilih atau drop gambar bukti</span>
                      <span className="text-[11px] text-[#5F6368]">
                        Pastikan nominal, tanggal, dan status transaksi terlihat.
                      </span>
                    </button>
                  )
                ) : (
                  <div className="mt-3 rounded border border-[#DADCE0] p-3">
                    <div className="flex items-center gap-3">
                      {preview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={preview} alt="Preview bukti pembayaran" className="h-20 w-20 rounded object-cover" />
                      ) : (
                        <span className="flex h-20 w-20 items-center justify-center rounded bg-[#F8F9FA] text-[#5F6368]">
                          <FileImage className="h-5 w-5" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-[#202124]">{file.name}</p>
                        <p className="mt-0.5 text-[11px] text-[#5F6368]">
                          {(file.size / 1024 / 1024).toFixed(2)} MB · belum dikirim
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Hapus file"
                        onClick={() => setFile(null)}
                      >
                        <Trash2 className="h-4 w-4 text-[#C5221F]" />
                      </Button>
                    </div>
                    <div className="mt-3">
                      <Button
                        type="button"
                        onClick={() => void upload()}
                        loading={uploading}
                        disabled={uploading}
                        size="lg"
                        className={cn(formButtonClass, "w-full rounded-xl text-base font-semibold")}
                      >
                        {uploading ? "Mengunggah..." : "Kirim bukti"}
                      </Button>
                    </div>
                  </div>
                )}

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
                <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-[#5F6368]">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                  Upload bukti tidak otomatis melunasi pesanan. Admin GEPRRREK memverifikasi setiap
                  pembayaran.
                </p>
              </div>
            ) : null}

            <div className="mt-6 border-t border-[#E8EAED] pt-5">
              <p className="text-sm font-medium text-[#202124]">Detail pesanan</p>
              <dl className="mt-3 space-y-2 text-sm">
                <DetailRow label="Nama" value={initial.customerName} />
                <DetailRow label="Jurusan" value={initial.major} />
                <DetailRow label="WhatsApp" value={`+${initial.whatsappNumber}`} />
                <DetailRow label="Catatan" value={initial.notes || "Tidak ada catatan"} />
                {session ? (
                  <>
                    <DetailRow label="Pickup" value={pickupLabel(session.sessionDate)} />
                    <DetailRow
                      label="Waktu"
                      value={`${formatTime(session.pickupStart)}–${formatTime(session.pickupEnd)} WIB`}
                    />
                    <DetailRow
                      label="Lokasi"
                      value={`${session.pickupLocation}${session.pickupFloor ? `, ${session.pickupFloor}` : ""}`}
                    />
                  </>
                ) : null}
              </dl>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#E8EAED] pt-4 text-sm">
              <Link
                href={`/tracking/${encodeURIComponent(initial.orderNumber)}?token=${encodeURIComponent(token)}`}
                className="font-medium text-brand underline-offset-4 hover:underline"
              >
                Lihat status lengkap
              </Link>
              {whatsappHref ? (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-brand underline-offset-4 hover:underline"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> WhatsApp admin
                </a>
              ) : null}
              {needsProof && !paid ? (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <button type="button" className="text-[#C5221F] underline-offset-4 hover:underline">
                      Batalkan pesanan
                    </button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Batalkan pesanan #{initial.orderNumber}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Kuota akan dikembalikan otomatis. Tindakan ini tidak bisa dibatalkan.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <label className="text-xs font-medium text-[#202124]">
                      Alasan (opsional)
                      <textarea
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        maxLength={200}
                        rows={2}
                        className="mt-1.5 w-full rounded border border-[#DADCE0] px-3 py-2 text-sm font-normal focus:border-brand focus:outline-none"
                        placeholder="Contoh: salah input jumlah"
                      />
                    </label>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Simpan pesanan</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={(e) => {
                          e.preventDefault();
                          void cancel();
                        }}
                        disabled={cancelling}
                      >
                        {cancelling ? "Membatalkan..." : "Ya, batalkan"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ) : null}
            </div>
          </div>
        </FormCard>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-[#5F6368]">
          Pesanan dibuat fresh setelah pembayaran diverifikasi oleh admin.
        </p>
      </FormContainer>
    </main>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-6">
      <dt className="shrink-0 text-[#5F6368]">{label}</dt>
      <dd className="max-w-[70%] break-words text-right font-medium">{value}</dd>
    </div>
  );
}

function formatCountdown(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
