import { z } from "zod";
import { isValidIndonesianPhone, normalizeWhatsApp } from "@/lib/format";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "@/types";

const phone = z
  .string()
  .trim()
  .min(1, "Nomor WhatsApp wajib diisi")
  .refine((v) => isValidIndonesianPhone(v), "Format nomor WhatsApp Indonesia tidak valid")
  .transform((v) => normalizeWhatsApp(v));

export const createOrderSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter")
    .max(80, "Nama maksimal 80 karakter"),
  major: z
    .string()
    .trim()
    .min(2, "Jurusan minimal 2 karakter")
    .max(80, "Jurusan maksimal 80 karakter"),
  whatsappNumber: phone,
  quantity: z.coerce
    .number({ invalid_type_error: "Jumlah harus berupa angka" })
    .int("Jumlah harus bilangan bulat")
    .min(1, "Jumlah minimal 1 bungkus")
    .max(100, "Jumlah maksimal 100 bungkus"),
  notes: z.string().trim().max(300, "Catatan maksimal 300 karakter").optional().default(""),
  idempotencyKey: z.string().min(8, "Kunci idempotensi tidak valid").max(100),
});

export type CreateOrderSchema = z.infer<typeof createOrderSchema>;

export const trackingLookupSchema = z.object({
  orderNumber: z.string().trim().min(4, "Nomor pesanan wajib diisi"),
  whatsappNumber: phone,
});

export const loginSchema = z.object({
  email: z.string().trim().email("Email tidak valid"),
  password: z.string().min(6, "Kata sandi minimal 6 karakter"),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, "Nama produk minimal 2 karakter").max(100),
  description: z.string().trim().min(5, "Deskripsi minimal 5 karakter").max(500),
  price: z.coerce.number().int().min(1000, "Harga minimal Rp1.000").max(10_000_000),
  isActive: z.coerce.boolean(),
  imageUrl: z.string().trim().optional(),
});

export const sessionSchema = z
  .object({
    sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
    maxQuantity: z.coerce.number().int().min(1, "Kuota minimal 1").max(10_000),
    pickupStart: z.string().regex(/^\d{2}:\d{2}$/, "Jam mulai tidak valid"),
    pickupEnd: z.string().regex(/^\d{2}:\d{2}$/, "Jam selesai tidak valid"),
    pickupLocation: z.string().trim().min(3, "Lokasi wajib diisi").max(160),
    pickupFloor: z.string().trim().max(80).optional().default(""),
    pickupNotes: z.string().trim().max(500).optional().default(""),
    minQuantity: z.coerce.number().int().min(1).max(50).optional().default(1),
    autoCloseOnFull: z.coerce.boolean().optional().default(true),
    isOpen: z.coerce.boolean().optional().default(true),
  })
  .refine((v) => v.pickupEnd > v.pickupStart, {
    message: "Jam selesai harus setelah jam mulai",
    path: ["pickupEnd"],
  })
  .refine((v) => v.minQuantity <= v.maxQuantity, {
    message: "Minimum order tidak boleh melebihi kuota",
    path: ["minQuantity"],
  });

export const settingsSchema = z.object({
  ownerWhatsappNumbers: z.string().max(300).optional(),
  reservationMinutes: z.coerce.number().int().min(5).max(1440),
  paymentFollowupMinutes: z.coerce.number().int().min(5).max(1440),
  autoCloseOnFull: z.coerce.boolean(),
  defaultMinQuantity: z.coerce.number().int().min(1).max(50),
  whatsappEnabled: z.coerce.boolean(),
  maxProofSizeMb: z.coerce.number().int().min(1).max(20),
  orderPrefix: z.string().trim().min(2).max(8).regex(/^[A-Z0-9]+$/, "Gunakan huruf kapital/angka"),
});

export const paymentConfigSchema = z.object({
  paymentInstructions: z.string().trim().min(5, "Instruksi pembayaran minimal 5 karakter").max(2000),
  qrisImageUrl: z.string().trim().optional(),
});

export const rejectPaymentSchema = z.object({
  reason: z.string().trim().min(3, "Alasan penolakan wajib diisi").max(300),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().min(3, "Alasan pembatalan wajib diisi").max(300),
});

export const orderStatusSchema = z.object({
  status: z.enum([
    "PREPARING",
    "READY_FOR_PICKUP",
    "COMPLETED",
    "PAYMENT_CONFIRMED",
  ] as const),
});

export const orderFilterSchema = z.object({
  search: z.string().optional().default(""),
  paymentStatus: z.enum(["ALL", ...PAYMENT_STATUSES]).optional().default("ALL"),
  orderStatus: z.enum(["ALL", ...ORDER_STATUSES]).optional().default("ALL"),
  sessionId: z.string().optional(),
  date: z.string().optional(),
});

export const waSimulatorSchema = z.object({
  phoneNumber: z.string().trim().min(6),
  text: z.string().trim().max(1000).optional().default(""),
  imageUrl: z.string().trim().optional(),
});

export const customerCancelSchema = z.object({
  orderNumber: z.string().min(3),
  token: z.string().min(10),
  reason: z.string().trim().max(200).optional(),
});
