import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({
  variant = "dark",
  className,
  href = "/",
  size = "md",
}: {
  variant?: "dark" | "light";
  className?: string;
  href?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const heights = { sm: 30, md: 38, lg: 48 };
  const height = heights[size];
  const img = (
    <Image
      src="/brand/logo.png"
      alt="GEPRRREK"
      width={Math.round(height * (2663 / 812))}
      height={height}
      priority
      className={cn("w-auto object-contain", className)}
      style={{ height }}
    />
  );
  if (!href) return img;
  return (
    <Link href={href} aria-label="GEPRRREK beranda" className="inline-flex shrink-0 items-center">
      {img}
    </Link>
  );
}

export function LogoMark({ className, size = 44 }: { className?: string; size?: number }) {
  return (
    <Image
      src="/brand/mark.png"
      alt=""
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      aria-hidden
    />
  );
}
