import type { Product } from "@/types";
import { formatRupiah, pickupLabel, timeRange } from "@/lib/format";

export type PickupLike = {
  sessionDate: string;
  pickupStart: string;
  pickupEnd: string;
  pickupLocation: string;
  pickupFloor: string;
};

export function pickupLines(session: PickupLike | null): string[] {
  if (!session) return ["Jadwal pickup belum tersedia"];
  return [
    pickupLabel(session.sessionDate),
    timeRange(session.pickupStart, session.pickupEnd),
    `${session.pickupLocation}${session.pickupFloor ? `, ${session.pickupFloor}` : ""}`,
  ];
}

export function productPrice(product: Product): string {
  return formatRupiah(product.price);
}

export function closedMessage(reason: string | null): string {
  switch (reason) {
    case "QUOTA_FULL":
      return "Kuota hari ini sudah penuh. Silakan cek lagi nanti.";
    case "MANUAL":
      return "Pesanan sedang ditutup oleh admin. Silakan cek lagi nanti.";
    case "NO_SESSION":
      return "Belum ada sesi pemesanan. Pantau terus ya!";
    case "PAYMENT_UNAVAILABLE":
      return "QRIS pembayaran belum tersedia. Hubungi admin GEPRRREK.";
    default:
      return "Pesanan sedang ditutup. Silakan cek kembali nanti.";
  }
}
