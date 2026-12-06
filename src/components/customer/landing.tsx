"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { FormCard, FormContainer, FormPage, formButtonClass } from "@/components/customer/form-ui";
import { useLiveOverview } from "@/components/customer/use-live-overview";
import { closedMessage, pickupLines } from "@/components/customer/pickup";
import { formatNumber, formatRupiah, pickupLabel, timeRange } from "@/lib/format";
import type { PublicOverviewDTO } from "@/lib/public";
import { cn } from "@/lib/utils";

export function Landing({ initial }: { initial: PublicOverviewDTO }) {
  const { data, stale, refresh } = useLiveOverview(initial);
  const { product, session, stats } = data;
  const canOrder = stats.isOpen && product.isActive && data.paymentAvailable;
  const closedText = !data.paymentAvailable
    ? closedMessage("PAYMENT_UNAVAILABLE")
    : closedMessage(stats.closedReason);
  const pickup = pickupLines(session);

  return (
    <FormPage>
      <header className="border-b border-[#DADCE0] bg-white">
        <div className="mx-auto flex h-14 w-full max-w-[720px] items-center justify-between gap-4 px-4">
          <Logo size="sm" />
          <nav className="flex items-center gap-4 text-[13px] text-[#5F6368]">
            <Link href="/tracking" className="transition hover:text-brand">
              Lacak pesanan
            </Link>
            <Link href="/admin" className="transition hover:text-brand">
              Admin
            </Link>
          </nav>
        </div>
      </header>

      <FormContainer className="py-8 sm:py-12">
        <FormCard>
          <div className="p-5 sm:p-9">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand">
              GEPRRREK · BINUS University Bandung
            </p>
            <h1 className="mt-2 text-[26px] font-normal leading-snug text-[#202124] sm:text-[32px]">
              Pesan Ayam Geprek
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5F6368]">{product.description}</p>

            <dl className="mt-6 space-y-3 border-t border-[#E8EAED] pt-5 text-sm">
              <InfoRow label="Harga" value={`${formatRupiah(product.price)} / bungkus`} strong />
              <InfoRow
                label="Sisa kuota"
                value={`${formatNumber(stats.remaining)} dari ${formatNumber(stats.maxQuantity)} bungkus`}
              />
              <InfoRow label="Hari pickup" value={session ? pickupLabel(session.sessionDate) : "Belum dijadwalkan"} />
              <InfoRow
                label="Waktu"
                value={
                  session
                    ? timeRange(session.pickupStart, session.pickupEnd)
                    : "Belum dijadwalkan"
                }
              />
              <InfoRow
                label="Lokasi"
                value={
                  session
                    ? `${pickup[2]}${session.pickupNotes ? ` — ${session.pickupNotes}` : ""}`
                    : "Belum dijadwalkan"
                }
              />
              <div className="flex items-start justify-between gap-6">
                <dt className="text-[#5F6368]">Status</dt>
                <dd className="text-right font-medium">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5",
                      canOrder ? "text-[#137333]" : "text-[#C5221F]"
                    )}
                  >
                    <span
                      className={cn("h-2 w-2 rounded-full", canOrder ? "bg-[#137333]" : "bg-[#C5221F]")}
                    />
                    {canOrder ? "Dibuka" : "Ditutup"}
                  </span>
                </dd>
              </div>
            </dl>

            {!canOrder ? (
              <p className="mt-5 rounded border border-[#FAD2CF] bg-[#FCE8E6] p-3 text-sm leading-relaxed text-[#C5221F]">
                {closedText}
              </p>
            ) : null}

            <div className="mt-7 flex flex-col gap-2 sm:flex-row">
              <Button
                asChild
                size="lg"
                className={cn(formButtonClass, "h-11 w-full px-6 text-sm sm:w-auto")}
              >
                <Link href="/order">Isi formulir pesanan</Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className={cn(formButtonClass, "h-11 w-full px-6 text-sm sm:w-auto")}
              >
                <Link href="/tracking">Lacak pesanan</Link>
              </Button>
            </div>

            <p className="mt-5 text-xs leading-relaxed text-[#5F6368]">
              Pembayaran memakai QRIS. Bukti pembayaran diverifikasi manual oleh admin sebelum pesanan
              diproses.
            </p>
          </div>
        </FormCard>

        <p className="mt-4 text-center text-[11px] text-[#5F6368]">
          {stale ? (
            <button type="button" onClick={() => void refresh()} className="text-brand underline">
              Koneksi lambat · muat ulang data
            </button>
          ) : (
            "Kuota dan status diperbarui otomatis."
          )}
        </p>
      </FormContainer>
    </FormPage>
  );
}

function InfoRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-6">
      <dt className="shrink-0 text-[#5F6368]">{label}</dt>
      <dd className={cn("max-w-[70%] break-words text-right", strong ? "font-semibold" : "font-medium")}>
        {value}
      </dd>
    </div>
  );
}
