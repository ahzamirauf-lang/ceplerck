import Link from "next/link";
import { ArrowLeft, Activity as ActivityIcon } from "lucide-react";
import { getStore } from "@/lib/store";
import { formatDateTime } from "@/lib/format";
import { ActivityLog } from "@/components/admin/activity-log";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity log" };

export default async function AdminActivityPage() {
  const logs = await getStore().listActivity(300);
  const latest = logs[0];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <Link href="/admin" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
        </Link>
        <div className="mt-2 flex items-center gap-2">
          <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">Activity log</h1>
          <span className="inline-flex h-7 items-center gap-1 rounded-full bg-brand/10 px-2.5 text-[10px] font-bold text-brand">
            <ActivityIcon className="h-3 w-3" /> {logs.length}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted">
          Jejak audit perubahan produk, QRIS, kuota, pesanan, dan pembayaran.
        </p>
      </div>

      {latest ? (
        <p className="rounded-2xl border border-black/[0.05] bg-white px-4 py-3 text-[10px] font-medium text-muted">
          Aktivitas terakhir {formatDateTime(latest.createdAt)} oleh {latest.actorLabel}.
        </p>
      ) : null}

      <ActivityLog logs={logs} />
    </div>
  );
}
