"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ImagePlus, Package, Save, Trash2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Product } from "@/types";
import { formatRupiah } from "@/lib/format";

export function ProductForm({ product }: { product: Product }) {
  const router = useRouter();
  const [name, setName] = useState(product.name);
  const [description, setDescription] = useState(product.description);
  const [price, setPrice] = useState(String(product.price));
  const [isActive, setIsActive] = useState(product.isActive);
  const [imageUrl, setImageUrl] = useState(product.imageUrl);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function chooseFile(next: File | null) {
    if (!next) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(next.type)) {
      toast.error("Gunakan JPG, PNG, atau WEBP.");
      return;
    }
    if (next.size > 5 * 1024 * 1024) {
      toast.error("Ukuran maksimal 5 MB.");
      return;
    }
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const form = new FormData();
      form.set("name", name);
      form.set("description", description);
      form.set("price", price);
      form.set("isActive", String(isActive));
      form.set("imageUrl", imageUrl);
      if (file) form.set("image", file);
      const res = await fetch("/api/admin/product", { method: "POST", body: form });
      const json = (await res.json()) as { error?: string; product?: Product };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal menyimpan produk.");
        return;
      }
      toast.success("Produk berhasil diperbarui.");
      if (json.product) {
        setImageUrl(json.product.imageUrl);
        setFile(null);
        setPreview(null);
      }
      router.refresh();
    } catch {
      toast.error("Tidak dapat menyimpan produk.");
    } finally {
      setSaving(false);
    }
  }

  const previewUrl = preview ?? imageUrl;

  return (
    <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[minmax(0,1fr),320px]">
      <div className="space-y-5">
        <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft sm:p-6">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
            <Package className="h-4 w-4 text-brand" /> Informasi produk
          </p>
          <div className="mt-5 space-y-4">
            <div>
              <Label htmlFor="product-name">Nama produk</Label>
              <Input id="product-name" value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5" maxLength={100} required />
            </div>
            <div>
              <Label htmlFor="product-description">Deskripsi</Label>
              <Textarea
                id="product-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1.5"
                rows={5}
                maxLength={500}
                required
              />
              <p className="mt-1 text-[10px] text-muted">{description.length}/500 karakter</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="product-price">Harga per bungkus (Rp)</Label>
                <Input
                  id="product-price"
                  type="number"
                  min={1000}
                  max={10_000_000}
                  step={500}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="mt-1.5"
                  required
                />
                <p className="mt-1 text-[10px] text-muted">Preview: {formatRupiah(Number(price) || 0)}</p>
              </div>
              <div>
                <Label htmlFor="product-active">Status jual</Label>
                <Select
                  id="product-active"
                  value={isActive ? "true" : "false"}
                  onChange={(e) => setIsActive(e.target.value === "true")}
                  className="mt-1.5"
                >
                  <option value="true">Aktif — bisa dipesan</option>
                  <option value="false">Nonaktif — sembunyikan order</option>
                </Select>
                <p className="mt-1 text-[10px] text-muted">Nonaktif akan menutup pemesanan customer.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft sm:p-6">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
            <ImagePlus className="h-4 w-4 text-brand" /> Foto produk
          </p>
          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="overflow-hidden rounded-2xl border border-border bg-surface">
              {previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewUrl} alt="Preview produk" className="h-40 w-full object-cover sm:w-52" />
              ) : (
                <div className="flex h-40 w-full items-center justify-center text-muted sm:w-52">
                  <ImagePlus className="h-8 w-8" />
                </div>
              )}
            </div>
            <div className="flex-1">
              <p className="text-xs leading-relaxed text-muted">
                Gunakan foto asli GEPRRREK. Rasio disarankan 1:1, JPG/PNG/WEBP maksimal 5 MB.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
                  <UploadCloud className="h-3.5 w-3.5" /> Pilih gambar
                </Button>
                {preview ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setFile(null);
                      setPreview(null);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-danger" /> Batalkan pilihan
                  </Button>
                ) : null}
              </div>
              {file ? <p className="mt-2 text-[10px] font-medium text-brand">{file.name}</p> : null}
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  chooseFile(e.target.files?.[0] ?? null);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
        </section>
      </div>

      <aside className="space-y-4">
        <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
          <p className="text-xs font-bold text-ink">Ringkasan</p>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between gap-3"><span className="text-muted">Produk</span><span className="max-w-[60%] text-right font-semibold text-ink">{name || "-"}</span></div>
            <div className="flex justify-between gap-3"><span className="text-muted">Harga</span><span className="font-bold text-brand">{formatRupiah(Number(price) || 0)}</span></div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Status</span>
              <span className={isActive ? "font-semibold text-success" : "font-semibold text-danger"}>{isActive ? "Aktif" : "Nonaktif"}</span>
            </div>
          </div>
          <p className="mt-3 rounded-xl bg-warning/[0.07] p-3 text-[10px] leading-relaxed text-[#8A5A12]">
            Perubahan harga hanya berlaku untuk pesanan baru. Pesanan lama tetap memakai snapshot harga saat dibuat.
          </p>
          <Button type="submit" className="mt-4 w-full" loading={saving}>
            {!saving && <Save className="h-4 w-4" />} Simpan produk
          </Button>
        </section>
        <p className="px-2 text-[10px] leading-relaxed text-muted">
          Diperbarui {new Date(product.updatedAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
        </p>
      </aside>
    </form>
  );
}
