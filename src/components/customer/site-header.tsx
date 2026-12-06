import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function SiteHeader({
  backHref = "/",
  backLabel = "Beranda",
}: {
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <header className="border-b border-[#DADCE0] bg-white">
      <div className="mx-auto flex h-14 w-full max-w-[720px] items-center justify-between gap-4 px-4">
        <Logo size="sm" />
        <nav className="flex items-center gap-4 text-[13px] text-[#5F6368]">
          <Link href="/tracking" className="transition hover:text-brand">
            Lacak pesanan
          </Link>
          <Link href={backHref} className="transition hover:text-brand">
            {backLabel}
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-[720px] px-4 py-8 text-center text-[11px] leading-relaxed text-[#80868B]">
      © {new Date().getFullYear()} GEPRRREK · Ayam Geprek
      <span className="mx-1.5">·</span>
      <Link href="/admin" className="hover:text-brand">
        Admin
      </Link>
    </footer>
  );
}
