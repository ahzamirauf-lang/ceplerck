import { describe, expect, it } from "vitest";
import {
  createOrderSchema,
  loginSchema,
  sessionSchema,
  settingsSchema,
  trackingLookupSchema,
} from "@/lib/validation/schemas";

describe("createOrderSchema", () => {
  const base = {
    customerName: "Ayu Lestari",
    major: "Sistem Informasi",
    whatsappNumber: "081234567890",
    quantity: 2,
    notes: "",
    idempotencyKey: "order-key-12345678",
  };

  it("normalizes an Indonesian WhatsApp number to 62 format", () => {
    const parsed = createOrderSchema.parse(base);
    expect(parsed.whatsappNumber).toBe("6281234567890");
  });

  it("rejects quantities below one and above one hundred", () => {
    expect(createOrderSchema.safeParse({ ...base, quantity: 0 }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...base, quantity: 101 }).success).toBe(false);
  });

  it("rejects non-integer quantities", () => {
    expect(createOrderSchema.safeParse({ ...base, quantity: 1.5 }).success).toBe(false);
  });

  it("rejects an invalid phone number", () => {
    expect(createOrderSchema.safeParse({ ...base, whatsappNumber: "12345" }).success).toBe(false);
  });

  it("requires a sufficiently long idempotency key", () => {
    expect(createOrderSchema.safeParse({ ...base, idempotencyKey: "short" }).success).toBe(false);
  });

  it("trims names and caps notes", () => {
    const parsed = createOrderSchema.parse({ ...base, customerName: "  Budi Santoso  " });
    expect(parsed.customerName).toBe("Budi Santoso");
    expect(createOrderSchema.safeParse({ ...base, notes: "x".repeat(301) }).success).toBe(false);
  });
});

describe("trackingLookupSchema", () => {
  it("normalizes the phone number used for lookup", () => {
    const parsed = trackingLookupSchema.parse({
      orderNumber: " CLP-2026-0001 ",
      whatsappNumber: "81234567890",
    });
    expect(parsed.orderNumber).toBe("CLP-2026-0001");
    expect(parsed.whatsappNumber).toBe("6281234567890");
  });
});

describe("sessionSchema", () => {
  const base = {
    sessionDate: "2026-12-06",
    maxQuantity: 50,
    pickupStart: "09:00",
    pickupEnd: "09:30",
    pickupLocation: "BINUS University Bandung",
    pickupFloor: "Lantai 5",
    pickupNotes: "",
    minQuantity: 1,
    autoCloseOnFull: true,
    isOpen: true,
  };

  it("accepts a valid session", () => {
    expect(sessionSchema.safeParse(base).success).toBe(true);
  });

  it("requires the pickup end to be after the start", () => {
    expect(sessionSchema.safeParse({ ...base, pickupEnd: "09:00" }).success).toBe(false);
  });

  it("prevents the minimum order from exceeding quota", () => {
    expect(sessionSchema.safeParse({ ...base, minQuantity: 51 }).success).toBe(false);
  });

  it("rejects malformed dates", () => {
    expect(sessionSchema.safeParse({ ...base, sessionDate: "06-12-2026" }).success).toBe(false);
  });
});

describe("settingsSchema", () => {
  it("accepts uppercase order prefixes only", () => {
    const base = {
      reservationMinutes: 60,
      paymentFollowupMinutes: 30,
      autoCloseOnFull: true,
      defaultMinQuantity: 1,
      whatsappEnabled: true,
      maxProofSizeMb: 5,
      orderPrefix: "CLP",
    };
    expect(settingsSchema.safeParse(base).success).toBe(true);
    expect(settingsSchema.safeParse({ ...base, orderPrefix: "clp" }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base, orderPrefix: "C-L" }).success).toBe(false);
  });

  it("rejects out-of-range reservation windows", () => {
    const base = {
      reservationMinutes: 4,
      paymentFollowupMinutes: 30,
      autoCloseOnFull: true,
      defaultMinQuantity: 1,
      whatsappEnabled: true,
      maxProofSizeMb: 5,
      orderPrefix: "CLP",
    };
    expect(settingsSchema.safeParse(base).success).toBe(false);
  });
});

describe("loginSchema", () => {
  it("validates email and password length", () => {
    expect(loginSchema.safeParse({ email: "owner@ceplerck.id", password: "secret12" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "not-an-email", password: "secret12" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "owner@ceplerck.id", password: "123" }).success).toBe(false);
  });
});
