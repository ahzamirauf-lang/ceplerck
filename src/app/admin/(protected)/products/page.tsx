import Link from "next/link";
import { ArrowLeft, ExternalLink, Package } from "lucide-react";
import { getStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { ProductForm } from "@/components/admin/product-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Produk" };

export default async function AdminProductsPage() {
  const product = await getStore().getProduct();
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/admin" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-ink">Produk</h1>
            <Badge variant={product.isActive ? "success" : "danger"}>{product.isActive ? "Aktif" : "Nonaktif"}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">Atur nama, deskripsi, harga, foto, dan status jual.</p>
        </div>
        <Link
          href="/"
          target="_blank"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-[11px] font-semibold text-ink transition hover:bg-surface"
        >
          <ExternalLink className="h-3.5 w-3.5 text-brand" /> Lihat di toko
        </Link>
      </div>

      <div className="flex items-start gap-2 rounded-2xl border border-brand/15 bg-brand/[0.04] p-4 text-[11px] leading-relaxed text-muted">
        <Package className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        Harga dan foto disimpan sebagai snapshot saat pesanan dibuat. Mengubah produk tidak akan mengubah pesanan yang sudah masuk.
      </div>

      <ProductForm product={product} />
    </div>
  );
}
