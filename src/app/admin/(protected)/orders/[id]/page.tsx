import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock3,
  ExternalLink,
  FileImage,
  Info,
  MapPin,
  MessageCircle,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Truck,
  User,
} from "lucide-react";
import { getStore } from "@/lib/store";
import { getAppUrl } from "@/lib/env";
import { formatDateTime, formatRupiah, formatTime, pickupLabel } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { OrderBadge, PaymentBadge } from "@/components/ui/status-badge";
import {
  AdminOrderActions,
  OrderTimeline,
  WhatsAppCustomerButton,
} from "@/components/admin/order-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Detail Pesanan" };

export default async function AdminOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await getStore().getOrderById(id);
  if (!order) notFound();

  const trackingUrl = `${getAppUrl()}/tracking/${encodeURIComponent(order.orderNumber)}?token=${encodeURIComponent(order.trackingToken)}`;
  const session = order.session;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/orders" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke pesanan
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">#{order.orderNumber}</h1>
            <PaymentBadge status={order.paymentStatus} />
            <OrderBadge status={order.orderStatus} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {order.customerName} · {order.major} · dibuat {formatDateTime(order.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyButton value={order.orderNumber} label="Salin nomor" />
          <WhatsAppCustomerButton
            phone={order.whatsappNumber}
            orderNumber={order.orderNumber}
            customerName={order.customerName}
            className="h-9"
          />
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr),minmax(320px,0.55fr)]">
        <div className="space-y-5">
          <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
                  <ReceiptText className="h-4 w-4 text-brand" /> Detail customer
                </p>
                <h2 className="mt-2 text-xl font-extrabold tracking-tight text-ink">{order.customerName}</h2>
              </div>
              <Badge variant="outline">{order.quantity} bungkus</Badge>
            </div>

            <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Detail icon={<User className="h-4 w-4" />} label="Nama" value={order.customerName} />
              <Detail icon={<ClipboardList className="h-4 w-4" />} label="Jurusan" value={order.major} />
              <Detail icon={<MessageCircle className="h-4 w-4" />} label="WhatsApp" value={`+${order.whatsappNumber}`} />
              <Detail icon={<Clock3 className="h-4 w-4" />} label="Dibuat" value={formatDateTime(order.createdAt)} />
              <Detail icon={<Clock3 className="h-4 w-4" />} label="Batas bayar" value={formatDateTime(order.reservationExpiresAt)} />
              <Detail icon={<CheckCircle2 className="h-4 w-4" />} label="Dibayar" value={order.paidAt ? formatDateTime(order.paidAt) : "-"} />
            </dl>

            <div className="mt-4 rounded-2xl bg-surface p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Catatan customer</p>
              <p className="mt-1 text-sm leading-relaxed text-ink">{order.notes || "Tidak ada catatan"}</p>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/15 bg-brand/[0.03] px-4 py-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Total pembayaran</p>
                <p className="mt-1 text-xl font-extrabold text-brand">{formatRupiah(order.totalPrice)}</p>
              </div>
              <p className="text-[11px] text-muted">
                {order.quantity} × {formatRupiah(order.unitPriceSnapshot)} (snapshot harga)
              </p>
            </div>

            {order.cancellationReason ? (
              <div className="mt-4 rounded-2xl border border-danger/20 bg-danger/[0.05] p-4 text-xs leading-relaxed text-danger">
                <strong>Dibatalkan:</strong> {order.cancellationReason}
                {order.cancelledAt ? <span className="text-danger/70"> · {formatDateTime(order.cancelledAt)}</span> : null}
              </div>
            ) : null}
          </section>

          <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
                <FileImage className="h-4 w-4 text-brand" /> Bukti pembayaran
              </p>
              <Badge variant="outline">{order.proofs.length} file</Badge>
            </div>
            {order.proofs.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-border p-6 text-center">
                <p className="text-sm font-semibold text-ink">Belum ada bukti</p>
                <p className="mt-1 text-xs text-muted">Customer belum mengunggah bukti pembayaran.</p>
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {order.proofs.map((proof, index) => (
                  <div key={proof.id} className="overflow-hidden rounded-2xl border border-border">
                    <a href={proof.fileUrl} target="_blank" rel="noreferrer" className="block bg-surface">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={proof.fileUrl} alt={`Bukti pembayaran ${index + 1}`} className="h-56 w-full object-contain" />
                    </a>
                    <div className="p-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant={
                            proof.verificationStatus === "APPROVED"
                              ? "success"
                              : proof.verificationStatus === "REJECTED"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {proof.verificationStatus === "APPROVED"
                            ? "Disetujui"
                            : proof.verificationStatus === "REJECTED"
                              ? "Ditolak"
                              : "Menunggu"}
                        </Badge>
                        <a href={proof.fileUrl} target="_blank" rel="noreferrer" className="text-[10px] font-semibold text-brand hover:underline">
                          Buka asli <ExternalLink className="inline h-3 w-3" />
                        </a>
                      </div>
                      <p className="mt-2 text-[10px] text-muted">Diunggah {formatDateTime(proof.uploadedAt)}</p>
                      {proof.rejectionReason ? (
                        <p className="mt-1 text-[10px] font-medium text-danger">Alasan: {proof.rejectionReason}</p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="grid gap-5 sm:grid-cols-2">
            <div className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
                <Truck className="h-4 w-4 text-brand" /> Pickup
              </p>
              {session ? (
                <>
                  <p className="mt-3 text-sm font-bold text-ink">{pickupLabel(session.sessionDate)}</p>
                  <p className="mt-0.5 text-xs font-semibold text-brand">
                    {formatTime(session.pickupStart)}–{formatTime(session.pickupEnd)} WIB
                  </p>
                  <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-muted">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {session.pickupLocation}
                    {session.pickupFloor ? `, ${session.pickupFloor}` : ""}
                  </p>
                  {session.pickupNotes ? <p className="mt-2 text-[10px] leading-relaxed text-muted">{session.pickupNotes}</p> : null}
                </>
              ) : (
                <p className="mt-3 text-xs text-muted">Sesi tidak ditemukan.</p>
              )}
            </div>

            <div className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
                <ShieldCheck className="h-4 w-4 text-brand" /> Tracking & QRIS
              </p>
              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                Link tracking pribadi customer. Hanya bagikan ke customer terkait.
              </p>
              <a
                href={trackingUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 flex items-center gap-1.5 break-all text-[10px] font-semibold text-brand hover:underline"
              >
                {trackingUrl} <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-surface p-2.5">
                {order.qrisImageUrlSnapshot ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={order.qrisImageUrlSnapshot} alt="QRIS snapshot" className="h-12 w-12 rounded-lg bg-white object-contain" />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-white text-muted"><QrCode className="h-5 w-5" /></span>
                )}
                <div>
                  <p className="text-[10px] font-bold text-ink">QRIS snapshot</p>
                  <p className="text-[9px] text-muted">Tidak berubah meski admin mengganti QRIS.</p>
                </div>
              </div>
            </div>
          </section>
        </div>

        <aside className="space-y-5">
          <AdminOrderActions order={order} />

          <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
              <Clock3 className="h-4 w-4 text-brand" /> Timeline
            </p>
            <div className="mt-4">
              <OrderTimeline order={order} />
            </div>
          </section>

          <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
              <Info className="h-4 w-4 text-brand" /> Metadata
            </p>
            <dl className="mt-3 space-y-2 text-[11px]">
              <Meta label="Order ID" value={order.id} mono />
              <Meta label="Session ID" value={order.sessionId} mono />
              <Meta label="Idempotency" value={order.idempotencyKey ?? "-"} mono />
              <Meta label="Follow-up" value={`${order.followupCount}×`} />
              <Meta label="Terakhir follow-up" value={order.lastFollowupAt ? formatDateTime(order.lastFollowupAt) : "-"} />
            </dl>
          </section>

          <div className="flex items-start gap-2 rounded-2xl border border-black/[0.05] bg-white p-4 text-[10px] leading-relaxed text-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
            Semua aksi admin dicatat ke activity log. Alur status harus berurutan agar customer menerima notifikasi yang benar.
          </div>
        </aside>
      </div>
    </div>
  );
}

function Detail({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-border/70 p-3">
      <span className="text-brand">{icon}</span>
      <div className="min-w-0">
        <dt className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</dt>
        <dd className="mt-0.5 break-words text-xs font-semibold text-ink">{value}</dd>
      </div>
    </div>
  );
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={mono ? "max-w-[65%] break-all text-right font-mono text-[9px] text-ink" : "text-right font-semibold text-ink"}>{value}</dd>
    </div>
  );
}
