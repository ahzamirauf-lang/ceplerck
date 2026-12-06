"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label, FieldError } from "@/components/ui/label";
import {
  FormCard,
  formButtonClass,
  formInputClass,
  formTextareaClass,
} from "@/components/customer/form-ui";
import { formatRupiah, formatTime, normalizeWhatsApp, pickupLabel } from "@/lib/format";
import type { PublicOverviewDTO } from "@/lib/public";
import { cn } from "@/lib/utils";

const schema = z.object({
  customerName: z.string().trim().min(2, "Nama minimal 2 karakter").max(80, "Nama maksimal 80 karakter"),
  major: z.string().trim().min(2, "Jurusan minimal 2 karakter").max(80, "Jurusan maksimal 80 karakter"),
  whatsappNumber: z
    .string()
    .trim()
    .min(1, "Nomor WhatsApp wajib diisi")
    .refine((v) => {
      const digits = v.replace(/\D/g, "");
      return /^(62|0)?8[1-9][0-9]{6,12}$/.test(digits);
    }, "Masukkan nomor Indonesia yang valid, contoh 81234567890"),
  quantity: z.coerce.number().int("Jumlah harus bilangan bulat").min(1, "Minimal 1 bungkus"),
  notes: z.string().trim().max(300, "Catatan maksimal 300 karakter").optional().default(""),
});

type FormValues = z.infer<typeof schema>;

function newIdempotencyKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `ord_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export function OrderWizard({
  data,
  botNumber,
}: {
  data: PublicOverviewDTO;
  botNumber: string | null;
}) {
  const router = useRouter();
  const { product, session, stats } = data;
  const [submitting, setSubmitting] = useState(false);
  const keyRef = useRef<string>("");

  const maxQty = Math.min(stats.remaining, 100);
  const minQty = session?.minQuantity ?? 1;

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: "onBlur",
    defaultValues: {
      customerName: "",
      major: "",
      whatsappNumber: "",
      quantity: minQty,
      notes: "",
    },
  });

  const quantity = form.watch("quantity") || 0;
  const total = useMemo(() => Math.max(0, quantity) * product.price, [quantity, product.price]);
  const closed = !stats.isOpen || !data.paymentAvailable || maxQty < minQty;

  function getIdempotencyKey() {
    if (keyRef.current) return keyRef.current;
    try {
      const existing = sessionStorage.getItem("ceplerck_order_key");
      if (existing) {
        keyRef.current = existing;
        return existing;
      }
      const key = newIdempotencyKey();
      sessionStorage.setItem("ceplerck_order_key", key);
      keyRef.current = key;
      return key;
    } catch {
      keyRef.current = newIdempotencyKey();
      return keyRef.current;
    }
  }

  async function onSubmit(values: FormValues) {
    if (closed) {
      toast.error("Pesanan sudah ditutup. Silakan cek kembali nanti.");
      return;
    }
    if (values.quantity < minQty) {
      form.setError("quantity", { message: `Minimum pemesanan ${minQty} bungkus.` });
      return;
    }
    if (values.quantity > maxQty) {
      form.setError("quantity", { message: `Sisa kuota hanya ${maxQty} bungkus.` });
      return;
    }

    setSubmitting(true);
    // Pre-open a blank tab inside the click gesture so popup blockers accept it.
    // We later redirect it to wa.me so customer starts a chat with the bot — Baileys
    // can only deliver outbound messages to numbers that have messaged it first.
    const chatWindow = botNumber ? window.open("about:blank", "_blank") : null;
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: values.customerName,
          major: values.major,
          whatsappNumber: normalizeWhatsApp(values.whatsappNumber),
          quantity: values.quantity,
          notes: values.notes ?? "",
          idempotencyKey: getIdempotencyKey(),
        }),
      });
      const json = (await res.json()) as { error?: string; paymentUrl?: string; orderNumber?: string };
      if (!res.ok || !json.paymentUrl) {
        toast.error(json.error ?? "Pesanan gagal dibuat.");
        setSubmitting(false);
        if (chatWindow) chatWindow.close();
        return;
      }
      try {
        sessionStorage.removeItem("ceplerck_order_key");
      } catch {
        // ignore storage denial
      }
      if (chatWindow && botNumber) {
        const orderLabel = json.orderNumber ? `#${json.orderNumber}` : "saya";
        const message = `Halo GEPRRREK, saya baru buat pesanan ${orderLabel}. Mohon kirim update pesanan ke WhatsApp ini.`;
        chatWindow.location.href = `https://wa.me/${botNumber}?text=${encodeURIComponent(message)}`;
      }
      toast.success("Pesanan dibuat. Lanjut ke pembayaran.");
      router.push(json.paymentUrl.replace(window.location.origin, ""));
    } catch {
      toast.error("Tidak dapat terhubung ke server. Periksa koneksimu lalu coba lagi.");
      setSubmitting(false);
      if (chatWindow) chatWindow.close();
    }
  }

  return (
    <FormCard>
      <div className="p-5 sm:p-8">
        <h1 className="text-[26px] font-normal leading-snug text-[#202124] sm:text-[30px]">
          Formulir Pesanan
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#5F6368]">
          {product.name} · {formatRupiah(product.price)} / bungkus
          {session ? (
            <>
              <br />
              Pickup {pickupLabel(session.sessionDate)}, {formatTime(session.pickupStart)}–
              {formatTime(session.pickupEnd)} WIB · {session.pickupLocation}
              {session.pickupFloor ? `, ${session.pickupFloor}` : ""}
            </>
          ) : null}
        </p>
        <p className="mt-1 text-xs text-[#5F6368]">
          Sisa kuota {stats.remaining} bungkus · minimum {minQty} bungkus.
        </p>

        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-6 space-y-6" noValidate>
          <Field
            label="Nama lengkap"
            htmlFor="customerName"
            required
            error={form.formState.errors.customerName?.message}
          >
            <Input
              id="customerName"
              autoComplete="name"
              placeholder="Contoh: Alya Putri"
              className={formInputClass}
              aria-invalid={!!form.formState.errors.customerName}
              {...form.register("customerName")}
            />
          </Field>

          <Field
            label="Jurusan / Departemen"
            htmlFor="major"
            required
            error={form.formState.errors.major?.message}
          >
            <Input
              id="major"
              placeholder="Contoh: Sistem Informasi"
              className={formInputClass}
              aria-invalid={!!form.formState.errors.major}
              {...form.register("major")}
            />
          </Field>

          <Field
            label="Nomor WhatsApp"
            htmlFor="whatsappNumber"
            required
            hint="Tanpa angka 0 di depan. Nomor ini dipakai untuk update status pesanan."
            error={form.formState.errors.whatsappNumber?.message}
          >
            <div className="flex">
              <span className="flex h-10 items-center rounded-l border border-r-0 border-[#DADCE0] bg-[#F8F9FA] px-3 text-sm text-[#5F6368]">
                +62
              </span>
              <Input
                id="whatsappNumber"
                inputMode="tel"
                autoComplete="tel"
                placeholder="81234567890"
                className={cn(formInputClass, "rounded-l-none")}
                aria-invalid={!!form.formState.errors.whatsappNumber}
                {...form.register("whatsappNumber")}
              />
            </div>
          </Field>

          <Field
            label="Jumlah bungkus"
            htmlFor="quantity"
            required
            hint={`Minimal ${minQty}, maksimal ${maxQty} bungkus.`}
            error={form.formState.errors.quantity?.message}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Kurangi jumlah"
                className="flex h-10 w-10 items-center justify-center rounded border border-[#DADCE0] bg-white text-[#5F6368] transition hover:bg-[#F8F9FA] disabled:opacity-40"
                disabled={quantity <= minQty}
                onClick={() => form.setValue("quantity", Math.max(minQty, quantity - 1), { shouldValidate: true })}
              >
                <Minus className="h-4 w-4" />
              </button>
              <input
                id="quantity"
                type="number"
                inputMode="numeric"
                min={minQty}
                max={maxQty}
                className="h-10 w-20 rounded border border-[#DADCE0] bg-white text-center text-sm font-semibold text-[#202124] focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                aria-label="Jumlah bungkus"
                {...form.register("quantity", { valueAsNumber: true })}
              />
              <button
                type="button"
                aria-label="Tambah jumlah"
                className="flex h-10 w-10 items-center justify-center rounded border border-[#DADCE0] bg-white text-[#5F6368] transition hover:bg-[#F8F9FA] disabled:opacity-40"
                disabled={quantity >= maxQty}
                onClick={() => form.setValue("quantity", Math.min(maxQty, quantity + 1), { shouldValidate: true })}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </Field>

          <Field
            label="Catatan"
            htmlFor="notes"
            hint="Opsional. Contoh: sambal dipisah, tanpa lalapan, extra pedas."
            error={form.formState.errors.notes?.message}
          >
            <Textarea
              id="notes"
              rows={3}
              placeholder="Tulis catatan di sini"
              className={formTextareaClass}
              maxLength={300}
              {...form.register("notes")}
            />
          </Field>

          <div className="border-t border-[#E8EAED] pt-5">
            <div className="flex items-center justify-between gap-4 rounded bg-[#F8F9FA] p-4">
              <div>
                <p className="text-xs text-[#5F6368]">Total pembayaran</p>
                <p className="mt-0.5 text-xs text-[#5F6368]">
                  {Math.max(quantity || 0, 0)} × {formatRupiah(product.price)}
                </p>
              </div>
              <p className="text-xl font-semibold text-[#202124]">{formatRupiah(total)}</p>
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={closed}
              loading={submitting}
              className={cn(formButtonClass, "mt-5 h-11 w-full px-6 text-sm sm:w-auto")}
            >
              {submitting ? "Mengirim..." : "Kirim pesanan"}
            </Button>

            <p className="mt-3 text-xs leading-relaxed text-[#5F6368]">
              Slot ditahan sementara setelah pesanan dibuat. Selesaikan pembayaran sebelum batas waktu agar
              pesanan tidak otomatis dibatalkan.
            </p>

            {closed ? (
              <p className="mt-3 rounded border border-[#FAD2CF] bg-[#FCE8E6] p-3 text-sm text-[#C5221F]">
                Kuota sudah habis atau pesanan ditutup. Kamu belum bisa mengirim formulir.
              </p>
            ) : null}
          </div>
        </form>
      </div>
    </FormCard>
  );
}

function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <Label htmlFor={htmlFor} className="font-normal text-[#202124]">
        {label}
        {required ? <span className="ml-0.5 text-[#C5221F]">*</span> : null}
      </Label>
      {hint ? <p className="mt-0.5 text-[11px] leading-relaxed text-[#5F6368]">{hint}</p> : null}
      <div className="mt-2">{children}</div>
      <FieldError>{error}</FieldError>
    </div>
  );
}
