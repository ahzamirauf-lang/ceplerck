"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo, LogoMark } from "@/components/brand/logo";

export function AdminLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Login gagal.");
        setLoading(false);
        return;
      }
      toast.success("Selamat datang kembali.");
      const next = params.get("next");
      router.replace(next && next.startsWith("/admin") ? next : "/admin");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Coba lagi.");
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-dvh bg-[#FAF9FF] lg:grid-cols-[1fr,0.92fr]">
      <div className="relative hidden overflow-hidden bg-brand-deep p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -left-32 top-10 h-96 w-96 rounded-full bg-brand/50 blur-[100px]" />
        <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-brand-yellow/20 blur-[90px]" />
        <div className="grain pointer-events-none absolute inset-0 opacity-40" />
        <div className="relative">
          <Logo variant="light" size="lg" href={null} />
        </div>
        <div className="relative max-w-lg">
          <span className="eyebrow bg-white/10 text-white/80">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-yellow" /> GEPRRREK Admin
          </span>
          <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-[-0.035em]">
            Kelola pesanan,
            <br />
            kuota, dan QRIS
            <br />
            <span className="text-brand-yellow">dalam satu tempat.</span>
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/55">
            Dashboard operasional GEPRRREK. Setiap aksi penting tercatat di activity log dan perubahan langsung diterima customer.
          </p>
        </div>
        <div className="relative grid grid-cols-3 gap-3">
          {[
            ["Realtime", "Status & kuota"],
            ["WhatsApp", "Notifikasi bot"],
            ["Audit", "Activity log"],
          ].map(([title, desc]) => (
            <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.06] p-3 backdrop-blur">
              <p className="text-xs font-bold text-white">{title}</p>
              <p className="mt-0.5 text-[10px] text-white/45">{desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex min-h-dvh flex-col">
        <div className="flex items-center justify-between px-5 py-5 sm:px-8">
          <div className="lg:hidden">
            <Logo size="sm" href={null} />
          </div>
          <Link
            href="/"
            className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke toko
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 py-6 sm:px-8">
          <div className="w-full max-w-md">
            <div className="mb-6 flex items-center gap-3">
              <LogoMark size={48} />
              <div>
                <p className="text-lg font-extrabold tracking-tight text-ink">Masuk ke dashboard</p>
                <p className="text-xs text-muted">Gunakan akun admin GEPRRREK.</p>
              </div>
            </div>

            <form onSubmit={submit} className="space-y-4 rounded-[2rem] border border-black/[0.06] bg-white p-6 shadow-card sm:p-7">
              <div>
                <Label htmlFor="email">Email admin</Label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="owner@ceplerck.id"
                    className="pl-10"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="password">Kata sandi</Label>
                <div className="relative mt-1.5">
                  <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Masukkan kata sandi"
                    className="pl-10 pr-11"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition hover:bg-surface hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error ? (
                <p role="alert" className="rounded-xl bg-danger/[0.07] px-3 py-2 text-xs font-medium text-danger">
                  {error}
                </p>
              ) : null}

              <Button type="submit" size="lg" className="w-full" loading={loading}>
                {!loading && <ShieldCheck className="h-4 w-4" />} Masuk
              </Button>
            </form>

            <p className="mt-4 text-center text-[11px] leading-relaxed text-muted">
              Hanya admin terdaftar yang bisa masuk. Sesi berakhir otomatis setelah 12 jam.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
