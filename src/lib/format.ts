import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("id-ID").format(value);
}

export function normalizeWhatsApp(input: string): string {
  let digits = String(input).replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "62" + digits.slice(1);
  else if (digits.startsWith("8")) digits = "62" + digits;
  else if (digits.startsWith("620")) digits = "62" + digits.slice(3);
  if (digits.startsWith("62")) return digits;
  return digits;
}

export function isValidIndonesianPhone(input: string): boolean {
  const n = normalizeWhatsApp(input);
  return /^62(8[1-9][0-9]{7,11}|2[1-9][0-9]{6,10}|[3-7][0-9]{7,11})$/.test(n);
}

export function toWaMeLink(phone: string, text?: string): string {
  const n = normalizeWhatsApp(phone);
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function formatDateLong(value: string | Date): string {
  const date = typeof value === "string" ? parseDateOnly(value) : value;
  return format(date, "EEEE, d MMMM yyyy", { locale: localeId });
}

export function formatDateShort(value: string | Date): string {
  const date = typeof value === "string" ? parseDateOnly(value) : value;
  return format(date, "d MMM yyyy", { locale: localeId });
}

export function formatDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return format(date, "d MMM yyyy, HH:mm", { locale: localeId });
}

export function formatTime(value: string): string {
  return value.slice(0, 5);
}

/** Parses YYYY-MM-DD as local noon to avoid timezone date shifts. */
export function parseDateOnly(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function todayInJakarta(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function tomorrowInJakarta(): string {
  const [y, m, d] = todayInJakarta().split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + 1));
  return date.toISOString().slice(0, 10);
}

export function minutesFromNow(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

export function isExpired(value: string | null | undefined): boolean {
  if (!value) return true;
  return new Date(value).getTime() <= Date.now();
}

export function maskPhone(phone: string): string {
  const n = normalizeWhatsApp(phone);
  if (n.length < 8) return n;
  return `${n.slice(0, 4)}${"*".repeat(n.length - 7)}${n.slice(-3)}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function cnDate(value: string): string {
  return formatDateTime(value);
}

const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function pickupLabel(value: string): string {
  const date = parseDateOnly(value);
  return `${DAY_NAMES[date.getDay()]}, ${date.getDate()} ${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
}

export function timeRange(start: string, end: string): string {
  return `${formatTime(start)}–${formatTime(end)} WIB`;
}
