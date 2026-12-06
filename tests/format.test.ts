import { describe, expect, it } from "vitest";
import {
  formatDateLong,
  formatRupiah,
  isValidIndonesianPhone,
  maskPhone,
  normalizeWhatsApp,
  pickupLabel,
  todayInJakarta,
  tomorrowInJakarta,
} from "@/lib/format";

describe("WhatsApp helpers", () => {
  it("normalizes local, 62, and bare 8 numbers", () => {
    expect(normalizeWhatsApp("0812-3456-7890")).toBe("6281234567890");
    expect(normalizeWhatsApp("+62 812 3456 7890")).toBe("6281234567890");
    expect(normalizeWhatsApp("81234567890")).toBe("6281234567890");
    expect(normalizeWhatsApp("6208123456789")).toBe("628123456789");
  });

  it("validates Indonesian mobile and landline formats", () => {
    expect(isValidIndonesianPhone("081234567890")).toBe(true);
    expect(isValidIndonesianPhone("62211234567")).toBe(true);
    expect(isValidIndonesianPhone("12345")).toBe(false);
  });

  it("masks the middle digits of a phone number", () => {
    const masked = maskPhone("6281234567890");
    expect(masked.startsWith("6281")).toBe(true);
    expect(masked.endsWith("890")).toBe(true);
    expect(masked).toContain("*");
    expect(masked).not.toContain("2345678");
  });
});

describe("date and money formatting", () => {
  it("formats rupiah without decimals", () => {
    expect(formatRupiah(15000)).toContain("15.000");
  });

  it("labels pickup dates in Indonesian", () => {
    expect(pickupLabel("2026-12-06")).toBe("Minggu, 6 Desember 2026");
    expect(formatDateLong("2026-12-06")).toContain("Minggu");
  });

  it("produces ISO dates for Jakarta and tomorrow", () => {
    expect(todayInJakarta()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(tomorrowInJakarta()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(tomorrowInJakarta() > todayInJakarta()).toBe(true);
  });
});
