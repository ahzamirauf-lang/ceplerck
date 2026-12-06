"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChefHat,
  Clock3,
  Copy,
  Loader2,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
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
import { Badge } from "@/components/ui/badge";
import { OrderBadge, PaymentBadge } from "@/components/ui/status-badge";
import type { OrderWithDetails } from "@/types";
import { ORDER_STATUS_LABELS } from "@/types";
import { cn } from "@/lib/utils";

type Action =
  | { action: "approve" }
  | { action: "review" }
  | { action: "reject"; reason: string }
  | { action: "cancel"; reason: string }
  | { action: "status"; status: "PREPARING" | "READY_FOR_PICKUP" | "COMPLETED" };

export function AdminOrderActions({ order }: { order: OrderWithDetails }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [cancelReason, setCancelReason] = useState("");

  const canVerify = ["PROOF_SUBMITTED", "UNDER_REVIEW", "REJECTED"].includes(order.paymentStatus);
  const canCancel = !["CANCELLED", "COMPLETED"].includes(order.orderStatus);
  const nextStatus =
    order.orderStatus === "PAYMENT_CONFIRMED"
      ? { status: "PREPARING" as const, label: "Mulai siapkan", icon: ChefHat }
      : order.orderStatus === "PREPARING"
        ? { status: "READY_FOR_PICKUP" as const, label: "Tandai siap diambil", icon: PackageCheck }
        : order.orderStatus === "READY_FOR_PICKUP"
          ? { status: "COMPLETED" as const, label: "Selesaikan pesanan", icon: CheckCircle2 }
          : null;

  async function run(key: string, body: Action) {
    setPending(key);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { error?: string; orderStatus?: string; paymentStatus?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Aksi gagal.");
        return;
      }
      toast.success("Status pesanan berhasil diperbarui.");
      router.refresh();
    } catch {
      toast.error("Tidak dapat terhubung ke server.");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-4">
      {canVerify ? (
        <section className="rounded-3xl border border-warning/25 bg-warning/[0.05] p-5">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#A96A0B]">
            <ShieldCheck className="h-4 w-4" /> Verifikasi pembayaran
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Pastikan nominal, tujuan, dan keaslian bukti sebelum menyetujui. Approve akan mengirim notifikasi WhatsApp ke customer.
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            {order.paymentStatus === "PROOF_SUBMITTED" ? (
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                loading={pending === "review"}
                disabled={Boolean(pending)}
                onClick={() => void run("review", { action: "review" })}
              >
                Tandai sedang ditinjau
              </Button>
            ) : null}
            <Button
              type="button"
              variant="success"
              className="flex-1"
              loading={pending === "approve"}
              disabled={Boolean(pending)}
              onClick={() => void run("approve", { action: "approve" })}
            >
              <Check className="h-4 w-4" /> Konfirmasi pembayaran
            </Button>
          </div>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="destructive" className="mt-2 w-full" disabled={Boolean(pending)}>
                <XCircle className="h-4 w-4" /> Tolak bukti pembayaran
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Tolak pembayaran #{order.orderNumber}?</AlertDialogTitle>
                <AlertDialogDescription>
                  Customer akan menerima notifikasi WhatsApp untuk mengunggah bukti baru atau membatalkan pesanan.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <label className="text-xs font-semibold text-ink">
                Alasan penolakan <span className="text-danger">*</span>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  rows={3}
                  maxLength={300}
                  placeholder="Contoh: Nominal tidak sesuai dengan total pesanan."
                  className="mt-1.5 w-full rounded-xl border border-border px-3 py-2 text-sm font-normal focus:border-brand focus:outline-none"
                />
              </label>
              <AlertDialogFooter>
                <AlertDialogCancel>Batal</AlertDialogCancel>
                <AlertDialogAction
                  disabled={rejectReason.trim().length < 3 || Boolean(pending)}
                  onClick={(e) => {
                    e.preventDefault();
                    void run("reject", { action: "reject", reason: rejectReason.trim() });
                  }}
                >
                  {pending === "reject" ? "Menolak..." : "Tolak pembayaran"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      ) : null}

      {order.paymentStatus === "PAID" && nextStatus ? (
        <section className="rounded-3xl border border-brand/20 bg-brand/[0.04] p-5">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand">Proses pesanan</p>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Status saat ini: <strong className="text-ink">{ORDER_STATUS_LABELS[order.orderStatus]}</strong>. Lanjutkan alur setelah pesanan benar-benar diproses.
          </p>
          <Button
            type="button"
            className="mt-4 w-full"
            loading={pending === nextStatus.status}
            disabled={Boolean(pending)}
            onClick={() => void run(nextStatus.status, { action: "status", status: nextStatus.status })}
          >
            <nextStatus.icon className="h-4 w-4" /> {nextStatus.label} <ArrowRight className="h-4 w-4" />
          </Button>
        </section>
      ) : null}

      {order.paymentStatus === "PAID" && order.orderStatus === "PAYMENT_CONFIRMED" ? (
        <div className="flex items-start gap-2 rounded-2xl border border-success/20 bg-success/[0.06] p-4 text-[11px] leading-relaxed text-[#0E8A57]">
          <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0" />
          Pembayaran sudah lunas. Pesanan siap masuk proses dapur.
        </div>
      ) : null}

      {canCancel ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center justify-center gap-1.5 text-[11px] font-semibold text-muted underline underline-offset-4 transition hover:text-danger"
              disabled={Boolean(pending)}
            >
              <AlertTriangle className="h-3.5 w-3.5" /> Batalkan pesanan (admin)
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Batalkan pesanan #{order.orderNumber}?</AlertDialogTitle>
              <AlertDialogDescription>
                Kuota akan dikembalikan otomatis. Jika pembayaran sudah lunas, status pembayaran akan menjadi REFUNDED dan customer perlu dihubungi untuk proses refund.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <label className="text-xs font-semibold text-ink">
              Alasan pembatalan <span className="text-danger">*</span>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                rows={3}
                maxLength={300}
                placeholder="Contoh: Customer meminta pembatalan."
                className="mt-1.5 w-full rounded-xl border border-border px-3 py-2 text-sm font-normal focus:border-brand focus:outline-none"
              />
            </label>
            <AlertDialogFooter>
              <AlertDialogCancel>Jangan batalkan</AlertDialogCancel>
              <AlertDialogAction
                disabled={cancelReason.trim().length < 3 || Boolean(pending)}
                onClick={(e) => {
                  e.preventDefault();
                  void run("cancel", { action: "cancel", reason: cancelReason.trim() });
                }}
              >
                {pending === "cancel" ? "Membatalkan..." : "Ya, batalkan"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  );
}

export function WhatsAppCustomerButton({
  phone,
  orderNumber,
  customerName,
  className,
}: {
  phone: string;
  orderNumber: string;
  customerName: string;
  className?: string;
}) {
  const href = `https://wa.me/${phone}?text=${encodeURIComponent(
    `Halo ${customerName}, kami dari GEPRRREK ingin menindaklanjuti pesanan #${orderNumber}.`
  )}`;
  return (
    <Button asChild variant="outline" className={className}>
      <a href={href} target="_blank" rel="noreferrer">
        <MessageCircle className="h-4 w-4" /> Chat customer
      </a>
    </Button>
  );
}

export function OrderTimeline({ order }: { order: OrderWithDetails }) {
  const steps = [
    { key: "created", label: "Pesanan dibuat", done: true, at: order.createdAt },
    {
      key: "proof",
      label: "Bukti pembayaran",
      done: Boolean(order.proofs.length),
      at: order.proofs[0]?.uploadedAt ?? null,
    },
    { key: "paid", label: "Pembayaran dikonfirmasi", done: order.paymentStatus === "PAID", at: order.paidAt },
    {
      key: "processing",
      label: "Diproses dapur",
      done: ["PREPARING", "READY_FOR_PICKUP", "COMPLETED"].includes(order.orderStatus),
      at: null,
    },
    {
      key: "ready",
      label: "Siap diambil",
      done: ["READY_FOR_PICKUP", "COMPLETED"].includes(order.orderStatus),
      at: null,
    },
    { key: "done", label: "Selesai", done: order.orderStatus === "COMPLETED", at: null },
  ];

  return (
    <ol className="relative space-y-0">
      {steps.map((step, index) => (
        <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
          {index < steps.length - 1 ? (
            <span
              className={cn(
                "absolute left-[11px] top-6 h-[calc(100%-12px)] w-0.5",
                step.done ? "bg-success/40" : "bg-border"
              )}
            />
          ) : null}
          <span
            className={cn(
              "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
              step.done ? "bg-success text-white" : "border border-border bg-white text-muted"
            )}
          >
            {step.done ? <Check className="h-3.5 w-3.5" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
          </span>
          <div className="pt-0.5">
            <p className={cn("text-xs font-bold", step.done ? "text-ink" : "text-muted")}>{step.label}</p>
            <p className="mt-0.5 text-[10px] text-muted">
              {step.at ? new Date(step.at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : step.done ? "Selesai" : "Menunggu"}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
