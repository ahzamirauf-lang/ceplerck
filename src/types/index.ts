export const ORDER_STATUSES = [
  "AWAITING_PAYMENT",
  "PAYMENT_VERIFICATION",
  "PAYMENT_CONFIRMED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "COMPLETED",
  "CANCELLED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "UNPAID",
  "PROOF_SUBMITTED",
  "UNDER_REVIEW",
  "PAID",
  "REJECTED",
  "EXPIRED",
  "REFUNDED",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: "Menunggu Pembayaran",
  PAYMENT_VERIFICATION: "Verifikasi Pembayaran",
  PAYMENT_CONFIRMED: "Pembayaran Dikonfirmasi",
  PREPARING: "Sedang Disiapkan",
  READY_FOR_PICKUP: "Siap Diambil",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  UNPAID: "Belum Dibayar",
  PROOF_SUBMITTED: "Bukti Terkirim",
  UNDER_REVIEW: "Sedang Ditinjau",
  PAID: "Lunas",
  REJECTED: "Ditolak",
  EXPIRED: "Kedaluwarsa",
  REFUNDED: "Dikembalikan",
};

export const ORDER_FLOW: OrderStatus[] = [
  "AWAITING_PAYMENT",
  "PAYMENT_VERIFICATION",
  "PAYMENT_CONFIRMED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "COMPLETED",
];

export const ADMIN_ROLES = ["owner", "admin", "staff"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export interface AdminUser {
  id: string;
  authUserId: string | null;
  email: string;
  name: string;
  role: AdminRole;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderSession {
  id: string;
  sessionDate: string;
  maxQuantity: number;
  reservedQuantity: number;
  isOpen: boolean;
  manualClosed: boolean;
  closedReason: string | null;
  pickupStart: string;
  pickupEnd: string;
  pickupLocation: string;
  pickupFloor: string;
  pickupNotes: string;
  minQuantity: number;
  autoCloseOnFull: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentConfig {
  id: string;
  qrisImageUrl: string;
  paymentInstructions: string;
  updatedAt: string;
  updatedBy: string | null;
}

export interface AppSettings {
  ownerWhatsappNumbers: string;
  reservationMinutes: number;
  paymentFollowupMinutes: number;
  autoCloseOnFull: boolean;
  defaultMinQuantity: number;
  whatsappEnabled: boolean;
  activeSessionId: string | null;
  maxProofSizeMb: number;
  orderPrefix: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  sessionId: string;
  customerName: string;
  major: string;
  whatsappNumber: string;
  quantity: number;
  notes: string;
  unitPriceSnapshot: number;
  totalPrice: number;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  reservationExpiresAt: string;
  trackingToken: string;
  qrisImageUrlSnapshot: string;
  paymentInstructionsSnapshot: string;
  idempotencyKey: string | null;
  paidAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  lastFollowupAt: string | null;
  followupCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentProof {
  id: string;
  orderId: string;
  fileUrl: string;
  uploadedAt: string;
  verificationStatus: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
}

export interface OrderWithDetails extends Order {
  session: OrderSession | null;
  proofs: PaymentProof[];
  adminVerifierName?: string | null;
}

export interface AdminActivityLog {
  id: string;
  adminId: string | null;
  actorLabel: string;
  action: string;
  description: string;
  createdAt: string;
}

export interface WhatsAppMessage {
  id: string;
  orderId: string | null;
  phoneNumber: string;
  messageType: string;
  direction: "INBOUND" | "OUTBOUND";
  messageId: string | null;
  deliveryStatus: string;
  body: string;
  createdAt: string;
}

export interface DashboardStats {
  totalOrders: number;
  totalPackages: number;
  totalRevenue: number;
  pendingPayments: number;
  confirmedPayments: number;
  cancelledOrders: number;
  remainingCapacity: number;
  awaitingVerification: number;
  paidRevenue: number;
}

export interface PublicOverview {
  product: Product;
  session: OrderSession | null;
  paymentConfig: PaymentConfig;
  settings: AppSettings;
  stats: {
    ordersReceived: number;
    packagesReserved: number;
    remaining: number;
    maxQuantity: number;
    isOpen: boolean;
    closedReason: string | null;
  };
  mode: "local" | "supabase";
}

export interface CreateOrderInput {
  customerName: string;
  major: string;
  whatsappNumber: string;
  quantity: number;
  notes?: string;
  idempotencyKey: string;
}

export interface OrderFilters {
  search?: string;
  paymentStatus?: PaymentStatus | "ALL";
  orderStatus?: OrderStatus | "ALL";
  sessionId?: string;
  date?: string;
  limit?: number;
}

export interface SalesPoint {
  date: string;
  orders: number;
  packages: number;
  revenue: number;
}
