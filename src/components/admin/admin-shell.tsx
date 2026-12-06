"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  BarChart3,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquareText,
  Package,
  QrCode,
  Settings,
  Store,
  Truck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Logo, LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AdminUser } from "@/types";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/orders", label: "Pesanan", icon: ClipboardList },
  { href: "/admin/pickup", label: "Pickup & Kuota", icon: Truck },
  { href: "/admin/products", label: "Produk", icon: Package },
  { href: "/admin/qris", label: "QRIS & Pembayaran", icon: QrCode },
  { href: "/admin/whatsapp", label: "WhatsApp", icon: MessageCircle },
  { href: "/admin/messages", label: "Pesan Bot", icon: MessageSquareText },
  { href: "/admin/activity", label: "Activity log", icon: Activity },
  { href: "/admin/settings", label: "Pengaturan", icon: Settings },
];

const SECONDARY = [
  { href: "/", label: "Lihat toko", icon: Store },
  { href: "/admin/orders?paymentStatus=UNDER_REVIEW", label: "Perlu verifikasi", icon: BarChart3 },
];

export function AdminShell({ admin, children }: { admin: AdminUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const active = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  async function logout() {
    setLoggingOut(true);
    try {
      const res = await fetch("/api/admin/logout", { method: "POST" });
      if (!res.ok) throw new Error("logout");
      toast.success("Berhasil keluar.");
      router.replace("/admin/login");
      router.refresh();
    } catch {
      toast.error("Gagal keluar. Coba lagi.");
      setLoggingOut(false);
    }
  }

  const nav = (
    <>
      <div className="flex h-16 items-center justify-between px-4">
        <Logo variant="light" size="sm" href="/admin" />
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Tutup menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mx-3 rounded-2xl border border-white/10 bg-white/[0.06] p-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-yellow text-xs font-extrabold text-brand-deep">
            {admin.name.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-white">{admin.name}</p>
            <p className="truncate text-[10px] text-white/40">{admin.email}</p>
          </div>
        </div>
        <span className="mt-2 inline-flex rounded-full bg-brand/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-white/75">
          {admin.role}
        </span>
      </div>

      <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        <p className="px-3 pb-1 pt-2 text-[9px] font-bold uppercase tracking-[0.2em] text-white/30">Operasional</p>
        {NAV.map((item) => {
          const isActive = active(item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition",
                isActive ? "bg-white text-brand-deep shadow-sm" : "text-white/55 hover:bg-white/[0.07] hover:text-white"
              )}
            >
              <item.icon className={cn("h-4 w-4", isActive ? "text-brand" : "text-white/35")} />
              <span className="flex-1">{item.label}</span>
              {isActive ? <ChevronRight className="h-3.5 w-3.5 text-brand" /> : null}
            </Link>
          );
        })}

        <p className="px-3 pb-1 pt-4 text-[9px] font-bold uppercase tracking-[0.2em] text-white/30">Lainnya</p>
        {SECONDARY.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-white/55 transition hover:bg-white/[0.07] hover:text-white"
          >
            <item.icon className="h-4 w-4 text-white/35" />
            <span className="flex-1">{item.label}</span>
            {item.href === "/" ? <ExternalLink className="h-3 w-3 text-white/25" /> : null}
          </Link>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <Button
          type="button"
          variant="ghost"
          className="w-full justify-start text-white/55 hover:bg-white/10 hover:text-white"
          size="sm"
          onClick={() => void logout()}
          loading={loggingOut}
        >
          {!loggingOut && <LogOut className="h-4 w-4" />} Keluar
        </Button>
      </div>
    </>
  );

  return (
    <div className="min-h-dvh bg-[#F7F6FB]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-brand-deep lg:flex">{nav}</aside>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Tutup menu"
            className="absolute inset-0 bg-brand-deep/60 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <aside className="relative flex h-full w-[82%] max-w-xs flex-col bg-brand-deep shadow-2xl">{nav}</aside>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-black/[0.05] bg-white/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-border text-ink lg:hidden"
            aria-label="Buka menu"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="hidden items-center gap-2 lg:flex">
            <LogoMark size={28} />
            <span className="text-xs font-bold text-ink">GEPRRREK Admin</span>
            <span className="text-muted/40">/</span>
            <span className="text-xs text-muted">Operations</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/"
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-[11px] font-semibold text-ink transition hover:bg-surface"
            >
              <Store className="h-3.5 w-3.5 text-brand" /> Toko <ExternalLink className="h-3 w-3 text-muted" />
            </Link>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand/10 text-[10px] font-extrabold text-brand">
              {admin.name.slice(0, 2).toUpperCase()}
            </div>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
