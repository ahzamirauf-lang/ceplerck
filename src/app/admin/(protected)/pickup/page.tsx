import Link from "next/link";
import { ArrowLeft, Clock3, Info, MapPin, Truck } from "lucide-react";
import { getStore } from "@/lib/store";
import { formatNumber, formatTime, pickupLabel } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { SessionManager } from "@/components/admin/session-manager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pickup & Kuota" };

export default async function AdminPickupPage() {
  const store = getStore();
  const [sessions, settings, active, overview] = await Promise.all([
    store.listSessions(),
    store.getSettings(),
    store.getActiveSession(),
    store.getPublicOverview(),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/admin" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">Pickup & Kuota</h1>
            <Badge variant={overview.stats.isOpen ? "success" : "danger"}>{overview.stats.isOpen ? "OPEN" : "CLOSED"}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">Kelola sesi pickup, kuota, dan ketersediaan pesanan.</p>
        </div>
        <Link
          href="/admin/qris"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-[11px] font-semibold text-ink transition hover:bg-surface"
        >
          <Info className="h-3.5 w-3.5 text-brand" /> Cek QRIS
        </Link>
      </div>

      {active ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-soft">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
              <Truck className="h-3.5 w-3.5 text-brand" /> Sesi aktif
            </p>
            <p className="mt-2 text-sm font-bold text-ink">{pickupLabel(active.sessionDate)}</p>
            <p className="text-[10px] text-muted">id: {active.id.slice(0, 8)}…</p>
          </div>
          <div className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-soft">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
              <Clock3 className="h-3.5 w-3.5 text-brand" /> Waktu pickup
            </p>
            <p className="mt-2 text-sm font-bold text-ink">
              {formatTime(active.pickupStart)}–{formatTime(active.pickupEnd)} WIB
            </p>
            <p className="text-[10px] text-muted">{formatNumber(overview.stats.remaining)} bungkus tersisa</p>
          </div>
          <div className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-soft">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
              <MapPin className="h-3.5 w-3.5 text-brand" /> Lokasi
            </p>
            <p className="mt-2 text-sm font-bold text-ink">{active.pickupLocation}</p>
            <p className="text-[10px] text-muted">{active.pickupFloor || "Tanpa detail lantai"}</p>
          </div>
        </div>
      ) : null}

      <SessionManager sessions={sessions} activeSessionId={settings.activeSessionId} initialSession={active} />
    </div>
  );
}
