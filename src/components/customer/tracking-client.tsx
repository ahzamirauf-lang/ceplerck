"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { FormCard, FormContainer, formButtonClass } from "@/components/customer/form-ui";
import {
  type OrderStatus,
  type OrderWithDetails,
  type PaymentProof,
  type PaymentStatus,
  PAYMENT_STATUS_LABELS,
  ORDER_STATUS_LABELS,
} from "@/types";
import { formatDateTime, formatRupiah, formatTime, pickupLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

interface TrackedOrder {
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  reservationExpiresAt: string;
  cancellationReason: string | null;
  proofs: PaymentProof[];
}

export function TrackingClient({
  initial,
  token,
  contactPhone,
  justConfirmed = false,
}: {
  initial: OrderWithDetails;
  token: string;
  contactPhone: string | null;
  justConfirmed?: boolean;
}) {
  const [live, setLive] = useState<TrackedOrder>({
    paymentStatus: initial.paymentStatus,
    orderStatus: initial.orderStatus,
    reservationExpiresAt: initial.reservationExpiresAt,
    cancellationReason: initial.cancellationReason,
    proofs: initial.proofs,
  });
  const [refreshing, setRefreshing] = useState(false);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(initial.orderNumber)}/status?token=${encodeURIComponent(token)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as TrackedOrder;
        setLive({
          paymentStatus: data.paymentStatus,
          orderStatus: data.orderStatus,
          reservationExpiresAt: data.reservationExpiresAt,
          cancellationReason: data.cancellationReason ?? null,
          proofs: data.proofs ?? [],
        });
        setLastChecked(new Date());
      }
    } catch {
      // Keep last known status; the page still works offline.
    } finally {
      setRefreshing(false);
    }
  }, [initial.orderNumber, token]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 10_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const paid = live.paymentStatus === "PAID";
  const cancelled = live.orderStatus === "CANCELLED";
  const paymentNeeded = !paid && !cancelled;
  const proofSubmitted =
    live.paymentStatus === "PROOF_SUBMITTED" || live.paymentStatus === "UNDER_REVIEW";
  const rejected = live.paymentStatus === "REJECTED";
  const latestProof = live.proofs[0] ?? null;
  const session = initial.session;
  const secondsLeft = useMemo(() => {
    if (now === null || paid || cancelled) return null;
    return Math.max(0, Math.floor((new Date(live.reservationExpiresAt).getTime() - now) / 1000));
  }, [now, paid, cancelled, live.reservationExpiresAt]);

  const paymentHref = `/payment/${encodeURIComponent(initial.orderNumber)}?token=${encodeURIComponent(token)}`;
  const whatsappHref = contactPhone
    ? `https://wa.me/${contactPhone}?text=${encodeURIComponent(
        `Halo GEPRRREK, saya ingin menanyakan pesanan #${initial.orderNumber} atas nama ${initial.customerName}.`
      )}`
    : null;

  const title = cancelled
    ? "Pesanan dibatalkan"
    : paid
      ? "Pesanan sedang berjalan"
      : proofSubmitted
        ? "Pesanan sedang diproses"
        : "Menunggu pembayaran";
  const description = cancelled
    ? "Slot pesanan sudah dikembalikan ke kuota. Kamu bisa memesan lagi jika masih tersedia."
    : paid
      ? "Pembayaran sudah dikonfirmasi. Pantau status persiapan dan jadwal pickup di halaman ini."
      : proofSubmitted
        ? "Bukti pembayaran sudah diterima. Admin sedang memverifikasi pembayaranmu. Status akan diperbarui otomatis."
        : rejected
          ? "Bukti pembayaran sebelumnya ditolak. Unggah ulang bukti agar pesanan bisa diproses."
          : "Selesaikan pembayaran QRIS dan unggah buktinya. Status diperbarui otomatis.";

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
              <div className="flex flex-wrap gap-2">
                <CopyButton value={initial.orderNumber} label="Salin nomor" />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded shadow-none"
                  onClick={() => void refresh()}
                  loading={refreshing}
                >
                  {refreshing ? "Memuat..." : "Muat ulang"}
                </Button>
              </div>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#5F6368]">{description}</p>
            {justConfirmed && proofSubmitted ? (
              <p className="mt-3 rounded border border-[#CEEAD6] bg-[#E6F4EA] p-3 text-sm leading-relaxed text-[#137333]">
                Konfirmasi diterima. Pesananmu sedang diproses.
              </p>
            ) : null}
            <p className="mt-1 text-[11px] text-[#80868B]">
              {lastChecked
                ? `Diperbarui ${lastChecked.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`
                : "Status diperbarui otomatis."}
            </p>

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

            {secondsLeft !== null && paymentNeeded && !proofSubmitted ? (
              <p className="mt-4 rounded border border-[#FEEFC3] bg-[#FEF7E0] p-3 text-sm text-[#7A4F01]">
                Sisa waktu pembayaran:{" "}
                <span className={cn("font-mono font-semibold", secondsLeft < 300 && "text-[#C5221F]")}>
                  {formatCountdown(secondsLeft)}
                </span>
              </p>
            ) : null}

            {cancelled ? (
              <div className="mt-6 border-t border-[#E8EAED] pt-5">
                <p className="text-sm leading-relaxed text-[#5F6368]">
                  {live.cancellationReason ?? initial.cancellationReason ?? "Pesanan telah dibatalkan."}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    asChild
                    className={cn(formButtonClass, "h-10 px-5 text-sm")}
                  >
                    <Link href="/order">Pesan lagi</Link>
                  </Button>
                  {whatsappHref ? (
                    <Button
                      asChild
                      variant="outline"
                      className="h-10 rounded px-5 text-sm shadow-none"
                    >
                      <a href={whatsappHref} target="_blank" rel="noreferrer">
                        Hubungi admin
                      </a>
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : (
              <>
                {session ? (
                  <Section title="Jadwal pickup">
                    <InfoRow label="Hari" value={pickupLabel(session.sessionDate)} />
                    <InfoRow
                      label="Waktu"
                      value={`${formatTime(session.pickupStart)}–${formatTime(session.pickupEnd)} WIB`}
                    />
                    <InfoRow
                      label="Lokasi"
                      value={`${session.pickupLocation}${session.pickupFloor ? `, ${session.pickupFloor}` : ""}`}
                    />
                    {session.pickupNotes ? <InfoRow label="Catatan" value={session.pickupNotes} /> : null}
                  </Section>
                ) : null}

                <Section title="Pembayaran">
                  {paymentNeeded ? (
                    proofSubmitted ? (
                      <>
                        <p className="text-sm leading-relaxed text-[#5F6368]">
                          Bukti pembayaran sudah dikirim. Admin sedang memverifikasi pembayaranmu.
                        </p>
                        <Button
                          asChild
                          variant="outline"
                          className="mt-3 h-10 rounded px-5 text-sm shadow-none"
                        >
                          <Link href={paymentHref}>Lihat halaman pembayaran</Link>
                        </Button>
                      </>
                    ) : rejected ? (
                      <>
                        <p className="text-sm leading-relaxed text-[#C5221F]">
                          Bukti pembayaran sebelumnya ditolak. Unggah ulang bukti agar pesanan bisa
                          diproses.
                        </p>
                        <Button
                          asChild
                          className={cn(formButtonClass, "mt-3 h-10 px-5 text-sm")}
                        >
                          <Link href={paymentHref}>Unggah ulang bukti</Link>
                        </Button>
                      </>
                    ) : (
                      <>
                        <p className="text-sm leading-relaxed text-[#5F6368]">
                          Masukkan nominal tepat <strong className="text-[#202124]">{formatRupiah(initial.totalPrice)}</strong>{" "}
                          saat membayar QRIS, lalu unggah buktinya.
                        </p>
                        <Button
                          asChild
                          className={cn(formButtonClass, "mt-3 h-10 px-5 text-sm")}
                        >
                          <Link href={paymentHref}>Buka halaman pembayaran</Link>
                        </Button>
                      </>
                    )
                  ) : (
                    <p className="text-sm leading-relaxed text-[#137333]">
                      Pembayaran sudah dikonfirmasi oleh admin.
                    </p>
                  )}

                  {latestProof ? (
                    <div className="mt-4 flex items-center gap-3 rounded border border-[#DADCE0] p-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={latestProof.fileUrl}
                        alt="Bukti pembayaran"
                        className="h-14 w-14 rounded object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-[#202124]">
                          {latestProof.verificationStatus === "APPROVED"
                            ? "Bukti disetujui"
                            : latestProof.verificationStatus === "REJECTED"
                              ? "Bukti ditolak"
                              : "Menunggu verifikasi"}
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
                      {paymentNeeded ? (
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="rounded shadow-none"
                        >
                          <Link href={paymentHref}>Ganti</Link>
                        </Button>
                      ) : null}
                    </div>
                  ) : paymentNeeded ? (
                    <p className="mt-3 text-xs text-[#5F6368]">Belum ada bukti pembayaran.</p>
                  ) : null}
                </Section>

                <Section title="Detail pesanan">
                  <InfoRow label="Nama" value={initial.customerName} />
                  <InfoRow label="Jurusan" value={initial.major} />
                  <InfoRow label="WhatsApp" value={`+${initial.whatsappNumber}`} />
                  <InfoRow label="Dibuat" value={formatDateTime(initial.createdAt)} />
                  <InfoRow label="Catatan" value={initial.notes || "Tidak ada catatan"} />
                </Section>

                <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#E8EAED] pt-4 text-sm">
                  {whatsappHref ? (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-brand underline-offset-4 hover:underline"
                    >
                      WhatsApp admin
                    </a>
                  ) : null}
                  <Link
                    href="/tracking"
                    className="font-medium text-brand underline-offset-4 hover:underline"
                  >
                    Cari pesanan lain
                  </Link>
                </div>
              </>
            )}
          </div>
        </FormCard>
      </FormContainer>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-6 border-t border-[#E8EAED] pt-5">
      <p className="text-sm font-medium text-[#202124]">{title}</p>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-6 py-1 text-sm">
      <span className="shrink-0 text-[#5F6368]">{label}</span>
      <span className="max-w-[70%] break-words text-right font-medium">{value}</span>
    </div>
  );
}

function formatCountdown(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
