"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckSquare, Loader2, Square } from "lucide-react";
import { Button } from "@/components/ui/button";

type Action = "PREPARING" | "READY_FOR_PICKUP" | "COMPLETED" | "CANCEL";

const ACTIONS: { key: Action; label: string; variant: "outline" | "destructive" }[] = [
  { key: "PREPARING", label: "Ke Dapur", variant: "outline" },
  { key: "READY_FOR_PICKUP", label: "Siap Ambil", variant: "outline" },
  { key: "COMPLETED", label: "Selesai", variant: "outline" },
  { key: "CANCEL", label: "Batalkan", variant: "destructive" },
];

export function BulkSelectToggle({
  id,
  selected,
  onToggle,
}: {
  id: string;
  selected: boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <button type="button" onClick={() => onToggle(id)} className="shrink-0 p-0.5" aria-label="Pilih">
      {selected ? (
        <CheckSquare className="h-4 w-4 text-brand" />
      ) : (
        <Square className="h-4 w-4 text-muted/40" />
      )}
    </button>
  );
}

export function BulkBar({
  orderIds,
  selected,
  onToggleAll,
  onClear,
}: {
  orderIds: string[];
  selected: Set<string>;
  onToggleAll: () => void;
  onClear: () => void;
}) {
  const router = useRouter();
  const [running, setRunning] = useState(false);

  async function run(action: Action) {
    if (selected.size === 0) return;
    setRunning(true);
    try {
      const res = await fetch("/api/admin/orders/bulk-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selected), action }),
      });
      const json = (await res.json()) as { success?: number; failed?: number; error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal mengubah status.");
        return;
      }
      toast.success(`${json.success} pesanan diubah${json.failed ? `, ${json.failed} gagal` : ""}.`);
      onClear();
      router.refresh();
    } catch {
      toast.error("Koneksi gagal.");
    } finally {
      setRunning(false);
    }
  }

  const allSelected = selected.size === orderIds.length && orderIds.length > 0;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onToggleAll}
        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[10px] font-bold text-muted transition hover:bg-surface hover:text-ink"
      >
        {allSelected ? <CheckSquare className="h-3.5 w-3.5 text-brand" /> : <Square className="h-3.5 w-3.5" />}
        {allSelected ? "Batal pilih" : "Pilih semua"}
      </button>

      {selected.size > 0 ? (
        <>
          <span className="text-[10px] font-semibold text-brand">{selected.size} dipilih</span>
          <div className="flex flex-wrap gap-1">
            {ACTIONS.map((a) => (
              <Button
                key={a.key}
                type="button"
                size="sm"
                variant={a.variant}
                disabled={running}
                onClick={() => void run(a.key)}
                className="h-7 px-2.5 text-[10px]"
              >
                {running ? <Loader2 className="h-3 w-3 animate-spin" /> : null} {a.label}
              </Button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
