import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Boxes,
  CalendarClock,
  CircleDollarSign,
  ClipboardList,
  Clock3,
  Info,
  MapPin,
  MessageCircle,
  PackageCheck,
  QrCode,
  ShoppingBag,
  Truck,
  Users,
} from "lucide-react";
import { getStore } from "@/lib/store";
import { getCurrentAdmin } from "@/lib/auth";
import { getDataMode } from "@/lib/env";
import { formatDateLong, formatDateTime, formatNumber, formatRupiah, formatTime, pickupLabel } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { OrderBadge, PaymentBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

export default async function AdminDashboardPage() {
  const store = getStore();
  const [admin, session, recent, activity, sales, allUnverified] = await Promise.all([
    getCurrentAdmin(),
    store.getActiveSession(),
    store.getRecentOrders(8),
    store.listActivity(6),
    store.getSalesByDay(7),
    store.listOrders({ paymentStatus: "UNDER_REVIEW", limit: 5 }),
  ]);

  const stats = await store.getDashboardStats(session?.id);
  const overview = await store.getPublicOverview();
  const pendingProof = await store.listOrders({ paymentStatus: "PROOF_SUBMITTED", limit: 5 });
  const queue = [...allUnverified, ...pendingProof]
    .filter((o, i, arr) => arr.findIndex((x) => x.id === o.id) === i)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  const progress = overview.stats.maxQuantity
    ? (overview.stats.packagesReserved / overview.stats.maxQuantity) * 100
    : 0;
  const maxSales = Math.max(1, ...sales.map((s) => s.packages));
  const greeting = greetingForNow();

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            {formatDateLong(new Date())}
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-[-0.03em] text-ink">
            {greeting}, {admin?.name.split(" ")[0] ?? "Owner"}.
          </h1>
          <p className="mt-1 text-sm text-muted">
            Ini ringkasan operasional GEPRRREK hari ini.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/whatsapp">
              <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/admin/orders">
              <ClipboardList className="h-3.5 w-3.5" /> Semua pesanan
            </Link>
          </Button>
        </div>
      </div>

      {!session ? (
        <div className="flex flex-col items-start gap-3 rounded-3xl border border-warning/30 bg-warning/[0.08] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-warning text-white">
              <AlertCircle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-ink">Belum ada sesi pickup aktif</p>
              <p className="mt-0.5 text-xs text-muted">
                Customer belum bisa memesan sampai kamu membuat dan mengaktifkan sesi pickup.
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="accent">
            <Link href="/admin/pickup">Buat sesi <ArrowRight className="h-3.5 w-3.5" /></Link>
          </Button>
        </div>
      ) : !overview.stats.isOpen ? (
        <div className="flex flex-col items-start gap-3 rounded-3xl border border-danger/20 bg-danger/[0.05] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-danger text-white">
              <AlertCircle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-ink">Pesanan sedang ditutup</p>
              <p className="mt-0.5 text-xs text-muted">
                {overview.stats.closedReason === "QUOTA_FULL"
                  ? "Kuota sesi aktif sudah penuh."
                  : "Buka kembali pesanan jika masih ada kuota."}
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="accent">
            <Link href="/admin/pickup">Kelola kuota <ArrowRight className="h-3.5 w-3.5" /></Link>
          </Button>
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={<ClipboardList className="h-5 w-5" />}
          label="Total pesanan"
          value={formatNumber(stats.totalOrders)}
          hint={`${formatNumber(stats.totalPackages)} bungkus · sesi aktif`}
          tone="brand"
        />
        <StatCard
          icon={<CircleDollarSign className="h-5 w-5" />}
          label="Pendapatan terkonfirmasi"
          value={formatRupiah(stats.paidRevenue)}
          hint={`${formatNumber(stats.confirmedPayments)} pembayaran lunas`}
          tone="success"
        />
        <StatCard
          icon={<Clock3 className="h-5 w-5" />}
          label="Menunggu tindakan"
          value={formatNumber(queue.length + stats.pendingPayments)}
          hint={`${stats.awaitingVerification} bukti perlu diverifikasi`}
          tone="warning"
        />
        <StatCard
          icon={<Boxes className="h-5 w-5" />}
          label="Sisa kuota"
          value={formatNumber(stats.remainingCapacity)}
          hint={`dari ${formatNumber(session?.maxQuantity ?? 0)} bungkus`}
          tone="ink"
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr),minmax(340px,0.65fr)]">
        <div className="space-y-5">
          <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
                  <Truck className="h-4 w-4 text-brand" /> Sesi pickup aktif
                </p>
                <h2 className="mt-2 text-xl font-extrabold tracking-tight text-ink">
                  {session ? pickupLabel(session.sessionDate) : "Belum ada sesi"}
                </h2>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  {session ? (
                    <>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5" /> {formatTime(session.pickupStart)}–{formatTime(session.pickupEnd)} WIB
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" /> {session.pickupLocation}
                        {session.pickupFloor ? `, ${session.pickupFloor}` : ""}
                      </span>
                    </>
                  ) : (
                    "Buat sesi untuk mulai menerima pesanan."
                  )}
                </p>
              </div>
              <Badge variant={overview.stats.isOpen ? "success" : "danger"}>
                <span className={cn("h-1.5 w-1.5 rounded-full", overview.stats.isOpen ? "bg-success" : "bg-danger")} />
                {overview.stats.isOpen ? "OPEN" : "CLOSED"}
              </Badge>
            </div>

            <div className="mt-5 rounded-2xl bg-surface p-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Terisi</p>
                  <p className="mt-1 text-2xl font-extrabold tracking-tight text-ink">
                    {formatNumber(overview.stats.packagesReserved)}{" "}
                    <span className="text-sm font-medium text-muted">/ {formatNumber(overview.stats.maxQuantity)} bungkus</span>
                  </p>
                </div>
                <p className="text-lg font-extrabold text-brand">{Math.round(progress)}%</p>
              </div>
              <Progress
                value={overview.stats.packagesReserved}
                max={Math.max(overview.stats.maxQuantity, 1)}
                className="mt-3"
                barClassName={progress >= 100 ? "bg-danger" : progress >= 80 ? "bg-warning" : "bg-brand"}
              />
              <div className="mt-2 flex flex-wrap justify-between gap-2 text-[10px] text-muted">
                <span>{formatNumber(overview.stats.ordersReceived)} pesanan diterima</span>
                <span>{formatNumber(overview.stats.remaining)} bungkus tersisa</span>
              </div>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              <Link
                href="/admin/pickup"
                className="flex items-center gap-2 rounded-xl border border-border px-3 py-2.5 text-xs font-semibold text-ink transition hover:border-brand hover:bg-brand/[0.03]"
              >
                <CalendarClock className="h-4 w-4 text-brand" /> Kelola sesi
              </Link>
              <Link
                href="/admin/qris"
                className="flex items-center gap-2 rounded-xl border border-border px-3 py-2.5 text-xs font-semibold text-ink transition hover:border-brand hover:bg-brand/[0.03]"
              >
                <QrCode className="h-4 w-4 text-brand" /> QRIS
              </Link>
              <Link
                href="/admin/products"
                className="flex items-center gap-2 rounded-xl border border-border px-3 py-2.5 text-xs font-semibold text-ink transition hover:border-brand hover:bg-brand/[0.03]"
              >
                <ShoppingBag className="h-4 w-4 text-brand" /> Produk
              </Link>
            </div>
          </section>

          <section className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white shadow-soft">
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
              <div>
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
                  <ClipboardList className="h-4 w-4 text-brand" /> Pesanan terbaru
                </p>
                <p className="mt-1 text-xs text-muted">8 pesanan terakhir yang masuk.</p>
              </div>
              <Link href="/admin/orders" className="inline-flex items-center gap-1 text-[11px] font-bold text-brand hover:underline">
                Lihat semua <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            {recent.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-bold text-ink">Belum ada pesanan</p>
                <p className="mt-1 text-xs text-muted">Pesanan customer akan muncul di sini.</p>
              </div>
            ) : (
              <div className="divide-y divide-border/70">
                {recent.map((order) => (
                  <Link
                    key={order.id}
                    href={`/admin/orders/${order.id}`}
                    className="flex flex-col gap-2 px-5 py-3.5 transition hover:bg-surface/70 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-[10px] font-extrabold text-brand">
                        {order.quantity}x
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink">
                          #{order.orderNumber} · {order.customerName}
                        </p>
                        <p className="mt-0.5 text-[10px] text-muted">
                          {order.major} · {formatDateTime(order.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 sm:shrink-0">
                      <span className="text-xs font-bold text-ink">{formatRupiah(order.totalPrice)}</span>
                      <PaymentBadge status={order.paymentStatus} />
                      <OrderBadge status={order.orderStatus} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
                  <PackageCheck className="h-4 w-4 text-brand" /> 7 hari terakhir
                </p>
                <p className="mt-1 text-xs text-muted">Jumlah bungkus per hari.</p>
              </div>
              <Badge variant="outline">{formatNumber(sales.reduce((sum, point) => sum + point.packages, 0))} bungkus</Badge>
            </div>
            {sales.length === 0 ? (
              <p className="mt-6 text-center text-xs text-muted">Belum ada data penjualan.</p>
            ) : (
              <div className="mt-5 flex h-36 items-end gap-2">
                {sales.map((point) => (
                  <div key={point.date} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                    <div className="flex h-28 w-full items-end rounded-xl bg-surface">
                      <div
                        className="w-full rounded-xl bg-gradient-to-t from-brand to-[#8B7BFF] transition-all"
                        style={{ height: `${Math.max(8, (point.packages / maxSales) * 100)}%` }}
                        title={`${point.packages} bungkus`}
                      />
                    </div>
                    <span className="text-[9px] font-semibold text-muted">
                      {new Date(`${point.date}T12:00:00`).toLocaleDateString("id-ID", { day: "2-digit", month: "short" })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
                <BadgeCheck className="h-4 w-4 text-brand" /> Perlu verifikasi
              </p>
              <Badge variant={queue.length ? "warning" : "success"}>{queue.length}</Badge>
            </div>
            {queue.length === 0 ? (
              <div className="mt-5 rounded-2xl bg-success/[0.06] p-4 text-center">
                <p className="text-xs font-bold text-[#0E8A57]">Semua beres!</p>
                <p className="mt-1 text-[11px] text-muted">Tidak ada bukti pembayaran yang menunggu.</p>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                {queue.map((order) => (
                  <Link
                    key={order.id}
                    href={`/admin/orders/${order.id}`}
                    className="block rounded-2xl border border-warning/25 bg-warning/[0.05] p-3 transition hover:border-warning/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-ink">#{order.orderNumber}</p>
                      <span className="text-[10px] font-bold text-[#A96A0B]">{formatRupiah(order.totalPrice)}</span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {order.customerName} · {order.quantity} bungkus
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <PaymentBadge status={order.paymentStatus} />
                      <span className="text-[9px] text-muted">{formatDateTime(order.createdAt)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
            <Button asChild variant="outline" size="sm" className="mt-4 w-full">
              <Link href="/admin/orders?paymentStatus=UNDER_REVIEW">
                Buka antrean verifikasi <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </section>

          <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
              <Activity className="h-4 w-4 text-brand" /> Aktivitas terbaru
            </p>
            {activity.length === 0 ? (
              <p className="mt-4 text-xs text-muted">Belum ada aktivitas.</p>
            ) : (
              <ol className="mt-4 space-y-3">
                {activity.map((item) => (
                  <li key={item.id} className="flex gap-2.5">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold leading-relaxed text-ink">{item.description}</p>
                      <p className="mt-0.5 text-[9px] text-muted">
                        {item.actorLabel} · {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <Link href="/admin/activity" className="mt-4 inline-flex text-[11px] font-bold text-brand hover:underline">
              Lihat semua aktivitas
            </Link>
          </section>

          <section className="rounded-3xl bg-brand-deep p-5 text-white shadow-soft">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-white/50">
              <Info className="h-4 w-4 text-brand-yellow" /> Mode data
            </p>
            <p className="mt-3 text-sm font-bold">{getDataMode() === "supabase" ? "Supabase production" : "Local SQLite"}</p>
            <p className="mt-1 text-[11px] leading-relaxed text-white/50">
              {getDataMode() === "supabase"
                ? "Data tersimpan di Supabase dan siap menerima realtime update."
                : "Data tersimpan lokal di .data/ceplerck.db. Gunakan Supabase untuk deployment production."}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-white/[0.06] p-2.5">
                <p className="text-lg font-extrabold text-brand-yellow">{formatNumber(stats.pendingPayments)}</p>
                <p className="text-[9px] text-white/40">Belum lunas</p>
              </div>
              <div className="rounded-xl bg-white/[0.06] p-2.5">
                <p className="text-lg font-extrabold text-brand-yellow">{formatNumber(stats.cancelledOrders)}</p>
                <p className="text-[9px] text-white/40">Dibatalkan</p>
              </div>
            </div>
          </section>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.05] bg-white px-4 py-3 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-brand" /> Semua perubahan tercatat di activity log.
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock3 className="h-3.5 w-3.5 text-success" /> Data dimuat {formatDateTime(new Date())}
        </span>
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  tone: "brand" | "success" | "warning" | "ink";
}) {
  const tones = {
    brand: "bg-brand/10 text-brand",
    success: "bg-success/10 text-[#0E8A57]",
    warning: "bg-warning/15 text-[#A96A0B]",
    ink: "bg-brand-deep/5 text-brand-deep",
  };
  return (
    <div className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <span className={cn("flex h-10 w-10 items-center justify-center rounded-2xl", tones[tone])}>{icon}</span>
        <ArrowUpRight className="h-4 w-4 text-muted/30" />
      </div>
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className="mt-1 break-words text-2xl font-extrabold tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-[10px] leading-relaxed text-muted">{hint}</p>
    </div>
  );
}

function greetingForNow() {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Jakarta" }).format(new Date())
  );
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 19) return "Selamat sore";
  return "Selamat malam";
}
