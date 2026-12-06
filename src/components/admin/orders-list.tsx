"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { PaymentBadge } from "@/components/ui/status-badge";
import { ORDER_STATUS_LABELS } from "@/types";
import type { OrderStatus, PaymentStatus } from "@/types";
import { BulkBar, BulkSelectToggle } from "@/components/admin/orders-bulk-bar";

export interface OrderRow {
  id: string;
  orderNumber: string;
  customerName: string;
  major: string;
  whatsappNumber: string;
  quantity: number;
  totalPrice: number;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  createdAt: string;
  sessionDate: string | null;
}

export function OrdersList({ orders }: { orders: OrderRow[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const toggle = useCallback(
    (id: string) =>
      setSelected((prev) => {
        const next = new Set(prev);
        next.has(id) ? next.delete(id) : next.add(id);
        return next;
      }),
    []
  );

  const toggleAll = useCallback(
    () =>
      setSelected((prev) =>
        prev.size === orders.length ? new Set() : new Set(orders.map((o) => o.id))
      ),
    [orders]
  );

  const clear = useCallback(() => setSelected(new Set()), []);

  const ids = orders.map((o) => o.id);

  return (
    <>
      <BulkBar orderIds={ids} selected={selected} onToggleAll={toggleAll} onClear={clear} />

      <div className="mt-3 overflow-hidden rounded-3xl border border-black/[0.06] bg-white shadow-soft">
        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface/80 text-[10px] uppercase tracking-[0.08em] text-muted">
              <tr>
                <th className="w-8 px-3 py-3">
                  <BulkSelectToggle
                    id="__all"
                    selected={selected.size === orders.length && orders.length > 0}
                    onToggle={toggleAll}
                  />
                </th>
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
                <tr
                  key={order.id}
                  className={`transition hover:bg-surface/60 ${selected.has(order.id) ? "bg-brand/[0.04]" : ""}`}
                >
                  <td className="px-3 py-3">
                    <BulkSelectToggle id={order.id} selected={selected.has(order.id)} onToggle={toggle} />
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-mono text-[11px] font-bold text-brand">#{order.orderNumber}</p>
                    <p className="mt-0.5 text-[10px] text-muted">{order.sessionDate ?? "-"}</p>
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

        {/* Mobile cards */}
        <div className="divide-y divide-border/70 md:hidden">
          {orders.map((order) => (
            <div
              key={order.id}
              className={`flex items-start gap-2 p-4 ${selected.has(order.id) ? "bg-brand/[0.04]" : ""}`}
            >
              <div className="mt-1">
                <BulkSelectToggle id={order.id} selected={selected.has(order.id)} onToggle={toggle} />
              </div>
              <Link href={`/admin/orders/${order.id}`} className="min-w-0 flex-1 active:opacity-80">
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
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
