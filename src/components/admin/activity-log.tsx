"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  CircleDot,
  Filter,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Truck,
  User,
} from "lucide-react";
import type { AdminActivityLog } from "@/types";
import { formatDateTime } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

function actionMeta(action: string) {
  if (action.startsWith("order.") || action.startsWith("orders."))
    return { icon: ShoppingBag, tone: "bg-brand/10 text-brand" };
  if (action.startsWith("payment.")) return { icon: ShieldCheck, tone: "bg-success/10 text-success" };
  if (action.startsWith("session.")) return { icon: Truck, tone: "bg-warning/15 text-[#9A650C]" };
  if (action.startsWith("settings.") || action.startsWith("product.") || action.startsWith("qris."))
    return { icon: Settings, tone: "bg-brand/10 text-brand" };
  if (action.includes("login") || action.includes("logout"))
    return { icon: User, tone: "bg-danger/10 text-danger" };
  return { icon: CircleDot, tone: "bg-surface text-muted" };
}

function titleOf(action: string): string {
  const map: Record<string, string> = {
    "order.created": "Pesanan dibuat",
    "order.cancelled": "Pesanan dibatalkan",
    "order.status_changed": "Status pesanan diubah",
    "payment.proof": "Bukti pembayaran",
    "payment.submitted": "Bukti pembayaran diunggah",
    "payment.under_review": "Pembayaran ditinjau",
    "payment.approved": "Pembayaran disetujui",
    "payment.rejected": "Pembayaran ditolak",
    "session.created": "Sesi pickup dibuat",
    "session.updated": "Sesi pickup diperbarui",
    "session.opened": "Pesanan dibuka",
    "session.closed": "Pesanan ditutup",
    "session.activated": "Sesi aktif diubah",
    "orders.opened": "Pesanan dibuka",
    "orders.closed": "Pesanan ditutup",
    "settings.updated": "Pengaturan diperbarui",
    "product.updated": "Produk diperbarui",
    "qris.updated": "QRIS diperbarui",
    "auth.login": "Admin login",
    "auth.logout": "Admin logout",
    "admin.login": "Admin login",
    "admin.logout": "Admin logout",
    "payment.proof_submitted": "Bukti pembayaran diunggah",
  };
  if (map[action]) return map[action];
  return action.replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function ActivityLog({ logs }: { logs: AdminActivityLog[] }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "order" | "payment" | "session" | "settings">("all");

  const kinds = [
    { id: "all", label: "Semua" },
    { id: "order", label: "Pesanan" },
    { id: "payment", label: "Pembayaran" },
    { id: "session", label: "Pickup" },
    { id: "settings", label: "Sistem" },
  ] as const;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      if (kind !== "all" && !log.action.startsWith(kind)) {
        if (!(kind === "settings" && (log.action.startsWith("product.") || log.action.startsWith("qris."))))
          return false;
      }
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.description.toLowerCase().includes(q) ||
        log.actorLabel.toLowerCase().includes(q)
      );
    });
  }, [logs, kind, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari aksi, aktor, deskripsi…"
            className="h-10 pl-10"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <Filter className="h-3.5 w-3.5 shrink-0 text-muted" />
          {kinds.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setKind(item.id)}
              className={cn(
                "whitespace-nowrap rounded-full px-3 py-1.5 text-[10px] font-bold transition",
                kind === item.id ? "bg-brand text-white" : "bg-white text-muted ring-1 ring-border hover:text-ink"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-white px-6 py-16 text-center">
          <Activity className="mx-auto h-9 w-9 text-muted" />
          <p className="mt-3 text-sm font-bold text-ink">Tidak ada aktivitas</p>
          <p className="mt-1 text-xs text-muted">
            {logs.length ? "Coba ubah filter atau kata kunci." : "Aktivitas admin akan muncul di sini."}
          </p>
        </div>
      ) : (
        <ol className="relative space-y-3 before:absolute before:bottom-2 before:left-[19px] before:top-2 before:w-px before:bg-black/[0.06]">
          {filtered.map((log) => {
            const meta = actionMeta(log.action);
            const Icon = meta.icon;
            return (
              <li key={log.id} className="relative flex gap-3 rounded-2xl border border-black/[0.05] bg-white p-3.5 shadow-soft">
                <span className={cn("z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", meta.tone)}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-xs font-bold text-ink">{titleOf(log.action)}</p>
                    <span className="font-mono text-[9px] font-semibold text-muted/70">{log.action}</span>
                  </div>
                  <p className="mt-1 break-words text-[11px] leading-relaxed text-muted">{log.description}</p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[10px] text-muted/80">
                    <span className="font-semibold text-ink/70">{log.actorLabel}</span>
                    <span>·</span>
                    <span>{formatDateTime(log.createdAt)}</span>
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
