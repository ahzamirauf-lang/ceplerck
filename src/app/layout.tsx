import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { getAppUrl } from "@/lib/env";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(getAppUrl()),
  title: {
    default: "CEPLERK — Ayam Geprek, Fresh & Nampol",
    template: "%s · CEPLERK",
  },
  description:
    "Pesan Ayam Geprek CEPLERK secara online. Fresh, pedas nampol, siap diambil di BINUS University Bandung.",
  icons: { icon: "/brand/mark-square.svg" },
  openGraph: {
    title: "CEPLERK — Ayam Geprek Online Ordering",
    description: "Pesan Ayam Geprek CEPLERK. Bayar QRIS, ambil sesuai jadwal.",
    images: ["/brand/product-placeholder.svg"],
  },
};

export const viewport: Viewport = {
  themeColor: "#3B0B08",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className={`${jakarta.variable} font-sans`}>
        {children}
        <Toaster
          position="top-center"
          richColors
          closeButton
          toastOptions={{ style: { borderRadius: "16px", fontFamily: "inherit" } }}
        />
      </body>
    </html>
  );
}
