import type {
  AdminActivityLog,
  AdminUser,
  AppSettings,
  CreateOrderInput,
  DashboardStats,
  Order,
  OrderFilters,
  OrderSession,
  OrderWithDetails,
  PaymentConfig,
  PaymentProof,
  Product,
  PublicOverview,
  SalesPoint,
  WhatsAppMessage,
} from "@/types";
import type { MessageConfig } from "@/lib/whatsapp/templates";

export interface Actor {
  id: string | null;
  label: string;
}

export interface CreateOrderResult {
  order: Order;
  session: OrderSession;
  reused: boolean;
}

export interface SessionInput {
  sessionDate: string;
  maxQuantity: number;
  pickupStart: string;
  pickupEnd: string;
  pickupLocation: string;
  pickupFloor: string;
  pickupNotes: string;
  minQuantity: number;
  autoCloseOnFull: boolean;
  isOpen: boolean;
}

export interface ProductInput {
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  isActive: boolean;
}

export interface SettingsInput {
  ownerWhatsappNumbers: string;
  reservationMinutes: number;
  paymentFollowupMinutes: number;
  autoCloseOnFull: boolean;
  defaultMinQuantity: number;
  whatsappEnabled: boolean;
  maxProofSizeMb: number;
  orderPrefix: string;
}

export interface WhatsAppSessionState {
  state: string;
  context: Record<string, unknown>;
}

export interface DataStore {
  readonly mode: "local" | "supabase";

  getProduct(): Promise<Product>;
  getPaymentConfig(): Promise<PaymentConfig>;
  getSettings(): Promise<AppSettings>;
  getActiveSession(): Promise<OrderSession | null>;
  listSessions(): Promise<OrderSession[]>;
  getSession(id: string): Promise<OrderSession | null>;
  getPublicOverview(): Promise<PublicOverview>;

  createOrder(input: CreateOrderInput): Promise<CreateOrderResult>;
  getOrderById(id: string): Promise<OrderWithDetails | null>;
  getOrderByNumber(orderNumber: string, token?: string): Promise<OrderWithDetails | null>;
  findOrderForTracking(orderNumber: string, phone: string): Promise<OrderWithDetails | null>;
  listOrders(filters: OrderFilters): Promise<OrderWithDetails[]>;
  getRecentOrders(limit: number): Promise<OrderWithDetails[]>;
  getDashboardStats(sessionId?: string): Promise<DashboardStats>;
  getSalesByDay(days: number): Promise<SalesPoint[]>;
  countOrders(sessionId: string): Promise<number>;

  updateProduct(input: ProductInput, actor: Actor): Promise<Product>;
  updatePaymentConfig(
    input: { qrisImageUrl: string; paymentInstructions: string },
    actor: Actor
  ): Promise<PaymentConfig>;
  updateSettings(input: SettingsInput, actor: Actor): Promise<AppSettings>;
  createSession(input: SessionInput, actor: Actor): Promise<OrderSession>;
  updateSession(id: string, input: SessionInput, actor: Actor): Promise<OrderSession>;
  setSessionOpen(
    id: string,
    open: boolean,
    reason: string | null,
    actor: Actor
  ): Promise<OrderSession>;
  setActiveSession(id: string, actor: Actor): Promise<void>;

  addPaymentProof(orderId: string, fileUrl: string): Promise<PaymentProof>;
  markPaymentUnderReview(orderId: string, actor: Actor): Promise<OrderWithDetails>;
  approvePayment(orderId: string, actor: Actor): Promise<OrderWithDetails>;
  rejectPayment(orderId: string, actor: Actor, reason: string): Promise<OrderWithDetails>;
  cancelOrder(orderId: string, actor: Actor, reason: string): Promise<OrderWithDetails>;
  updateOrderStatus(
    orderId: string,
    status: "PREPARING" | "READY_FOR_PICKUP" | "COMPLETED" | "PAYMENT_CONFIRMED",
    actor: Actor
  ): Promise<OrderWithDetails>;

  getAdminByEmail(email: string): Promise<(AdminUser & { passwordHash?: string }) | null>;
  getAdminByAuthId(authId: string): Promise<AdminUser | null>;
  linkAdminAuthUser(email: string, authId: string): Promise<void>;
  logActivity(adminId: string | null, actorLabel: string, action: string, description: string): Promise<void>;
  listActivity(limit: number): Promise<AdminActivityLog[]>;

  recordWhatsAppMessage(input: {
    orderId?: string | null;
    phoneNumber: string;
    messageType: string;
    direction: "INBOUND" | "OUTBOUND";
    messageId?: string | null;
    deliveryStatus?: string;
    body: string;
  }): Promise<void>;
  updateWhatsAppDelivery(messageId: string, status: string): Promise<void>;
  listWhatsAppMessages(limit: number): Promise<WhatsAppMessage[]>;
  markWebhookEvent(id: string): Promise<boolean>;
  getWhatsAppSession(phone: string): Promise<WhatsAppSessionState | null>;
  setWhatsAppSession(phone: string, state: string, context: Record<string, unknown>): Promise<void>;

  getMessageConfig(): Promise<MessageConfig>;
  saveMessageTemplates(
    input: { templates: Record<string, string>; enabled: Record<string, boolean> },
    actor: Actor
  ): Promise<MessageConfig>;
  getOrdersForPickupReminder(sessionDate: string): Promise<OrderWithDetails[]>;

  expireReservations(): Promise<number>;
  getOrdersForFollowup(): Promise<Order[]>;
  markFollowup(orderId: string): Promise<void>;
  findLatestOrderByPhone(phone: string): Promise<OrderWithDetails | null>;
}
