"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label, FieldError } from "@/components/ui/label";
import { formButtonClass, formInputClass } from "@/components/customer/form-ui";

export function TrackingLookup() {
  const router = useRouter();
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, whatsappNumber: phone }),
      });
      const json = (await res.json()) as { error?: string; url?: string };
      if (!res.ok || !json.url) {
        setError(json.error ?? "Pesanan tidak ditemukan.");
        return;
      }
      toast.success("Pesanan ditemukan.");
      router.push(json.url.replace(window.location.origin, ""));
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div>
        <Label htmlFor="orderNumber" className="font-normal text-[#202124]">
          Nomor pesanan
        </Label>
        <Input
          id="orderNumber"
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
          placeholder="CLP-2026-0001"
          className={`${formInputClass} mt-2 uppercase`}
          autoComplete="off"
          required
        />
      </div>
      <div>
        <Label htmlFor="phone" className="font-normal text-[#202124]">
          Nomor WhatsApp
        </Label>
        <Input
          id="phone"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="81234567890"
          inputMode="tel"
          autoComplete="tel"
          className={`${formInputClass} mt-2`}
          required
        />
        <p className="mt-1 text-[11px] leading-relaxed text-[#5F6368]">
          Gunakan nomor yang sama saat memesan.
        </p>
      </div>
      <FieldError>{error}</FieldError>
      <Button
        type="submit"
        loading={loading}
        className={`${formButtonClass} h-11 w-full px-6 text-sm sm:w-auto`}
      >
        {loading ? "Mencari..." : "Cari pesanan"}
      </Button>
    </form>
  );
}
