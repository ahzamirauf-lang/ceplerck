import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Filter,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { getStore } from "@/lib/store";
import { formatDateTime, formatRupiah, formatNumber } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/progress";
import { PaymentBadge } from "@/components/ui/status-badge";
import { orderFilterSchema } from "@/lib/validation/schemas";
import { ORDER_STATUSES, PAYMENT_STATUSES, ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/types";
import type { OrderFilters } from "@/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pesanan" };

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const flat = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value])
  );
  const parsed = orderFilterSchema.safeParse({
    search: flat.search ?? "",
    paymentStatus: flat.paymentStatus || "ALL",
    orderStatus: flat.orderStatus || "ALL",
    sessionId: flat.sessionId || undefined,
    date: flat.date || undefined,
  });
  const filters: OrderFilters = parsed.success
    ? { ...parsed.data, limit: 200 }
    : { search: "", paymentStatus: "ALL", orderStatus: "ALL", limit: 200 };

  const store = getStore();
  const [orders, sessions, stats] = await Promise.all([
    store.listOrders(filters),
    store.listSessions(),
    store.getDashboardStats(),
  ]);

  const hasFilter = Boolean(
    filters.search || filters.paymentStatus !== "ALL" || filters.orderStatus !== "ALL" || filters.sessionId || filters.date
  );
  const totalPackages = orders.reduce((sum, order) => sum + (order.orderStatus === "CANCELLED" ? 0 : order.quantity), 0);
  const totalValue = orders.reduce((sum, order) => sum + (order.paymentStatus === "PAID" ? order.totalPrice : 0), 0);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Operasional</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-[-0.03em] text-ink">Pesanan</h1>
          <p className="mt-1 text-sm text-muted">Cari, filter, verifikasi pembayaran, dan kelola status pesanan.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/orders?paymentStatus=UNDER_REVIEW">
              <CheckCircle2 className="h-3.5 w-3.5 text-warning" /> Perlu verifikasi
              {stats.awaitingVerification > 0 ? <Badge variant="warning">{stats.awaitingVerification}</Badge> : null}
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/orders?paymentStatus=UNPAID">
              <ClipboardList className="h-3.5 w-3.5" /> Belum bayar
            </Link>
          </Button>
        </div>
      </div>

      <form className="rounded-3xl border border-black/[0.06] bg-white p-4 shadow-soft sm:p-5" method="get">
        <div className="flex items-center gap-2 pb-3">
          <SlidersHorizontal className="h-4 w-4 text-brand" />
          <p className="text-xs font-bold text-ink">Filter pesanan</p>
          {hasFilter ? (
            <Link href="/admin/orders" className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-danger">
              <X className="h-3 w-3" /> Reset
            </Link>
          ) : null}
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(220px,1fr),180px,180px,180px,160px,auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              name="search"
              defaultValue={filters.search ?? ""}
              placeholder="Cari nomor, nama, atau WhatsApp..."
              className="h-11 pl-10"
              aria-label="Cari pesanan"
            />
          </div>
          <Select name="paymentStatus" defaultValue={filters.paymentStatus ?? "ALL"} aria-label="Status pembayaran">
            <option value="ALL">Semua pembayaran</option>
            {PAYMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {PAYMENT_STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
          <Select name="orderStatus" defaultValue={filters.orderStatus ?? "ALL"} aria-label="Status pesanan">
            <option value="ALL">Semua status</option>
            {ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {ORDER_STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
          <Select name="sessionId" defaultValue={filters.sessionId ?? ""} aria-label="Sesi pickup">
            <option value="">Semua sesi</option>
            {sessions.map((session) => (
              <option key={session.id} value={session.id}>
                {session.sessionDate} · {session.pickupStart.slice(0, 5)}
              </option>
            ))}
          </Select>
          <div className="relative">
            <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <Input
              type="date"
              name="date"
              defaultValue={filters.date ?? ""}
              className="h-11 pl-9 text-xs"
              aria-label="Tanggal dibuat"
            />
          </div>
          <Button type="submit" className="h-11">
            <Filter className="h-4 w-4" /> Terapkan
          </Button>
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <Badge variant="outline">{orders.length} pesanan ditampilkan</Badge>
        <Badge variant="outline">{formatNumber(totalPackages)} bungkus</Badge>
        <Badge variant="success">{formatRupiah(totalValue)} lunas</Badge>
        {hasFilter ? <span className="text-muted">Filter aktif · maksimal 200 hasil terbaru</span> : null}
      </div>

      <div className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white shadow-soft">
        {orders.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="Tidak ada pesanan"
            description={hasFilter ? "Coba ubah atau reset filter." : "Pesanan customer akan muncul di sini setelah dibuat."}
            action={
              hasFilter ? (
                <Button asChild variant="outline" size="sm">
                  <Link href="/admin/orders">Reset filter</Link>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface/80 text-[10px] uppercase tracking-[0.08em] text-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Pesanan</th>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Jumlah</th>
                    <th className="px-4 py-3 font-semibold">Total</th>
                    <th className="px-4 py-3 font-semibold">Pembayaran</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Dibuat</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {orders.map((order) => (
                    <tr key={order.id} className="transition hover:bg-surface/60">
                      <td className="px-4 py-3">
                        <p className="font-mono text-[11px] font-bold text-brand">#{order.orderNumber}</p>
                        <p className="mt-0.5 text-[10px] text-muted">{order.session?.sessionDate ?? "-"}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{order.customerName}</p>
                        <p className="mt-0.5 text-[10px] text-muted">{order.major} · +{order.whatsappNumber}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-ink">{order.quantity}</td>
                      <td className="px-4 py-3 font-bold text-ink">{formatRupiah(order.totalPrice)}</td>
                      <td className="px-4 py-3"><PaymentBadge status={order.paymentStatus} /></td>
                      <td className="px-4 py-3">
                        <span className="text-[10px] font-semibold text-muted">{ORDER_STATUS_LABELS[order.orderStatus]}</span>
                      </td>
                      <td className="px-4 py-3 text-[10px] text-muted">{formatDateTime(order.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="inline-flex h-8 items-center gap-1 rounded-full bg-brand/10 px-3 text-[10px] font-bold text-brand transition hover:bg-brand hover:text-white"
                        >
                          Detail <ArrowRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-border/70 md:hidden">
              {orders.map((order) => (
                <Link key={order.id} href={`/admin/orders/${order.id}`} className="block p-4 transition active:bg-surface">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-[11px] font-bold text-brand">#{order.orderNumber}</p>
                      <p className="mt-1 text-sm font-bold text-ink">{order.customerName}</p>
                      <p className="text-[10px] text-muted">{order.major} · +{order.whatsappNumber}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-extrabold text-ink">{formatRupiah(order.totalPrice)}</p>
                      <p className="text-[10px] text-muted">{order.quantity} bungkus</p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <PaymentBadge status={order.paymentStatus} />
                    <Badge variant="outline">{ORDER_STATUS_LABELS[order.orderStatus]}</Badge>
                    <span className="ml-auto text-[9px] text-muted">{formatDateTime(order.createdAt)}</span>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>

      <p className="text-center text-[10px] leading-relaxed text-muted">
        Menampilkan maksimal 200 pesanan terbaru. Gunakan pencarian &amp; filter untuk mempersempit hasil.
      </p>
    </div>
  );
}
