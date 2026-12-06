import { randomUUID } from "node:crypto";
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
import { todayInJakarta } from "@/lib/format";
import {
  DEFAULT_MESSAGES,
  MESSAGE_KEYS,
  enabledKeyFor,
  resolveConfig,
  settingKeyFor,
  type MessageConfig,
} from "@/lib/whatsapp/templates";
import { createServiceClient } from "@/lib/supabase/server";
import type {
  Actor,
  CreateOrderResult,
  DataStore,
  ProductInput,
  SessionInput,
  SettingsInput,
  WhatsAppSessionState,
} from "@/lib/store/types";

type Row = Record<string, unknown>;
const now = () => new Date().toISOString();
const b = (v: unknown) => v === true;

function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

function mapOrder(row: Row): Order {
  return {
    id: String(row.id),
    orderNumber: String(row.order_number),
    sessionId: String(row.session_id),
    customerName: String(row.customer_name),
    major: String(row.major),
    whatsappNumber: String(row.whatsapp_number),
    quantity: Number(row.quantity),
    notes: String(row.notes ?? ""),
    unitPriceSnapshot: Number(row.unit_price_snapshot),
    totalPrice: Number(row.total_price),
    paymentStatus: row.payment_status as Order["paymentStatus"],
    orderStatus: row.order_status as Order["orderStatus"],
    reservationExpiresAt: String(row.reservation_expires_at),
    trackingToken: String(row.tracking_token),
    qrisImageUrlSnapshot: String(row.qris_image_url_snapshot ?? ""),
    paymentInstructionsSnapshot: String(row.payment_instructions_snapshot ?? ""),
    idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : null,
    paidAt: row.paid_at ? String(row.paid_at) : null,
    cancelledAt: row.cancelled_at ? String(row.cancelled_at) : null,
    cancellationReason: row.cancellation_reason ? String(row.cancellation_reason) : null,
    lastFollowupAt: row.last_followup_at ? String(row.last_followup_at) : null,
    followupCount: Number(row.followup_count ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapSession(row: Row): OrderSession {
  return {
    id: String(row.id),
    sessionDate: String(row.session_date),
    maxQuantity: Number(row.max_quantity),
    reservedQuantity: Number(row.reserved_quantity),
    isOpen: b(row.is_open),
    manualClosed: b(row.manual_closed),
    closedReason: row.closed_reason ? String(row.closed_reason) : null,
    pickupStart: String(row.pickup_start),
    pickupEnd: String(row.pickup_end),
    pickupLocation: String(row.pickup_location),
    pickupFloor: String(row.pickup_floor ?? ""),
    pickupNotes: String(row.pickup_notes ?? ""),
    minQuantity: Number(row.min_quantity ?? 1),
    autoCloseOnFull: b(row.auto_close_on_full),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapProof(row: Row): PaymentProof {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    fileUrl: String(row.file_url),
    uploadedAt: String(row.uploaded_at),
    verificationStatus: row.verification_status as PaymentProof["verificationStatus"],
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    verifiedBy: row.verified_by ? String(row.verified_by) : null,
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
  };
}

function mapProduct(row: Row): Product {
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description),
    price: Number(row.price),
    imageUrl: String(row.image_url ?? ""),
    isActive: b(row.is_active),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapSettings(rows: Row[]): AppSettings {
  const map = new Map(rows.map((r) => [String(r.setting_key), String(r.setting_value ?? "")]));
  return {
    ownerWhatsappNumbers: map.get("owner_whatsapp_numbers") ?? "",
    reservationMinutes: Number(map.get("reservation_minutes") ?? 60),
    paymentFollowupMinutes: Number(map.get("payment_followup_minutes") ?? 30),
    autoCloseOnFull: map.get("auto_close_on_full") !== "false",
    defaultMinQuantity: Number(map.get("default_min_quantity") ?? 1),
    whatsappEnabled: map.get("whatsapp_enabled") !== "false",
    activeSessionId: map.get("active_session_id") || null,
    maxProofSizeMb: Number(map.get("max_proof_size_mb") ?? 5),
    orderPrefix: map.get("order_prefix") || "CLP",
  };
}

function mapPaymentConfig(row: Row | null): PaymentConfig {
  if (!row) {
    return { id: "default", qrisImageUrl: "", paymentInstructions: "", updatedAt: now(), updatedBy: null };
  }
  return {
    id: String(row.id),
    qrisImageUrl: String(row.qris_image_url ?? ""),
    paymentInstructions: String(row.payment_instructions ?? ""),
    updatedAt: String(row.updated_at),
    updatedBy: row.updated_by ? String(row.updated_by) : null,
  };
}

class SupabaseStore implements DataStore {
  readonly mode = "supabase" as const;

  private db() {
    return createServiceClient();
  }

  private async fetchSettings(): Promise<AppSettings> {
    const rows = must(await this.db().from("app_settings").select("*")) as Row[];
    return mapSettings(rows ?? []);
  }

  private async fetchSession(id: string): Promise<OrderSession | null> {
    const { data, error } = await this.db().from("order_sessions").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapSession(data as Row) : null;
  }

  private async fetchActiveSession(settings?: AppSettings): Promise<OrderSession | null> {
    const s = settings ?? (await this.fetchSettings());
    if (s.activeSessionId) {
      const session = await this.fetchSession(s.activeSessionId);
      if (session) return session;
    }
    const { data, error } = await this.db()
      .from("order_sessions")
      .select("*")
      .gte("session_date", todayInJakarta())
      .order("session_date", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapSession(data as Row) : null;
  }

  async getProduct(): Promise<Product> {
    const { data, error } = await this.db()
      .from("products")
      .select("*")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Produk belum dikonfigurasi.");
    return mapProduct(data as Row);
  }

  async getPaymentConfig(): Promise<PaymentConfig> {
    const { data, error } = await this.db().from("payment_config").select("*").eq("id", "default").maybeSingle();
    if (error) throw new Error(error.message);
    return mapPaymentConfig((data as Row) ?? null);
  }

  async getSettings(): Promise<AppSettings> {
    return this.fetchSettings();
  }

  async getActiveSession(): Promise<OrderSession | null> {
    return this.fetchActiveSession();
  }

  async listSessions(): Promise<OrderSession[]> {
    const { data, error } = await this.db()
      .from("order_sessions")
      .select("*")
      .order("session_date", { ascending: false });
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(mapSession);
  }

  async getSession(id: string): Promise<OrderSession | null> {
    return this.fetchSession(id);
  }

  async getPublicOverview(): Promise<PublicOverview> {
    await this.expireReservations();
    const [product, paymentConfig, settings] = await Promise.all([
      this.getProduct(),
      this.getPaymentConfig(),
      this.getSettings(),
    ]);
    const session = await this.fetchActiveSession(settings);
    if (!session) {
      return {
        product,
        session: null,
        paymentConfig,
        settings,
        stats: {
          ordersReceived: 0,
          packagesReserved: 0,
          remaining: 0,
          maxQuantity: 0,
          isOpen: false,
          closedReason: "NO_SESSION",
        },
        mode: this.mode,
      };
    }
    const stats = must(
      await this.db().rpc("ceplerck_public_stats", { p_session_id: session.id })
    ) as Row;
    return {
      product,
      session,
      paymentConfig,
      settings,
      stats: {
        ordersReceived: Number(stats.orders_received ?? 0),
        packagesReserved: Number(stats.packages_reserved ?? 0),
        remaining: Number(stats.remaining ?? 0),
        maxQuantity: Number(stats.max_quantity ?? session.maxQuantity),
        isOpen: b(stats.is_open),
        closedReason: stats.closed_reason ? String(stats.closed_reason) : null,
      },
      mode: this.mode,
    };
  }

  async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    const data = must(
      await this.db().rpc("ceplerck_create_order", {
        p_customer_name: input.customerName,
        p_major: input.major,
        p_whatsapp: input.whatsappNumber,
        p_quantity: input.quantity,
        p_notes: input.notes ?? "",
        p_idempotency_key: input.idempotencyKey,
      })
    ) as { order: Row; session: Row; reused: boolean };
    return {
      order: mapOrder(data.order),
      session: mapSession(data.session),
      reused: Boolean(data.reused),
    };
  }

  async getOrderById(id: string): Promise<OrderWithDetails | null> {
    const { data, error } = await this.db().from("orders").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const order = mapOrder(data as Row);
    const [session, proofRes] = await Promise.all([
      this.fetchSession(order.sessionId),
      this.db().from("payment_proofs").select("*").eq("order_id", id).order("uploaded_at", { ascending: false }),
    ]);
    if (proofRes.error) throw new Error(proofRes.error.message);
    return {
      ...order,
      session,
      proofs: ((proofRes.data ?? []) as Row[]).map(mapProof),
    };
  }

  async getOrderByNumber(orderNumber: string, token?: string): Promise<OrderWithDetails | null> {
    if (!token) return null;
    const { data, error } = await this.db()
      .from("orders")
      .select("id")
      .eq("order_number", orderNumber)
      .eq("tracking_token", token)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return this.getOrderById(String((data as Row).id));
  }

  async findOrderForTracking(orderNumber: string, phone: string): Promise<OrderWithDetails | null> {
    const { data, error } = await this.db()
      .from("orders")
      .select("id")
      .eq("order_number", orderNumber.trim().toUpperCase())
      .eq("whatsapp_number", phone)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return this.getOrderById(String((data as Row).id));
  }

  async listOrders(filters: OrderFilters): Promise<OrderWithDetails[]> {
    await this.expireReservations();
    let query = this.db().from("orders").select("*").order("created_at", { ascending: false });
    if (filters.search) {
      query = query.or(
        `order_number.ilike.%${filters.search}%,customer_name.ilike.%${filters.search}%,whatsapp_number.ilike.%${filters.search}%`
      );
    }
    if (filters.paymentStatus && filters.paymentStatus !== "ALL") {
      query = query.eq("payment_status", filters.paymentStatus);
    }
    if (filters.orderStatus && filters.orderStatus !== "ALL") {
      query = query.eq("order_status", filters.orderStatus);
    }
    if (filters.sessionId) query = query.eq("session_id", filters.sessionId);
    if (filters.date) {
      query = query.gte("created_at", `${filters.date}T00:00:00.000Z`).lte("created_at", `${filters.date}T23:59:59.999Z`);
    }
    const { data, error } = await query.limit(Math.min(Math.max(filters.limit ?? 100, 1), 500));
    if (error) throw new Error(error.message);
    const orders = ((data ?? []) as Row[]).map(mapOrder);
    const sessions = await this.listSessions();
    const sessionMap = new Map(sessions.map((s) => [s.id, s]));
    return orders.map((o) => ({ ...o, session: sessionMap.get(o.sessionId) ?? null, proofs: [] }));
  }

  async getRecentOrders(limit: number): Promise<OrderWithDetails[]> {
    return this.listOrders({ limit });
  }

  async getDashboardStats(sessionId?: string): Promise<DashboardStats> {
    await this.expireReservations();
    const stats = must(
      await this.db().rpc("ceplerck_dashboard_stats", { p_session_id: sessionId ?? null })
    ) as Row;
    return {
      totalOrders: Number(stats.total_orders ?? 0),
      totalPackages: Number(stats.total_packages ?? 0),
      totalRevenue: Number(stats.paid_revenue ?? 0),
      paidRevenue: Number(stats.paid_revenue ?? 0),
      pendingPayments: Number(stats.pending_payments ?? 0),
      confirmedPayments: Number(stats.confirmed_payments ?? 0),
      cancelledOrders: Number(stats.cancelled_orders ?? 0),
      awaitingVerification: Number(stats.awaiting_verification ?? 0),
      remainingCapacity: Number(stats.remaining_capacity ?? 0),
    };
  }

  async getSalesByDay(days: number): Promise<SalesPoint[]> {
    const since = new Date(Date.now() - (days - 1) * 86400_000).toISOString();
    const { data, error } = await this.db()
      .from("orders")
      .select("created_at, quantity, total_price, payment_status, order_status")
      .gte("created_at", since)
      .neq("order_status", "CANCELLED");
    if (error) throw new Error(error.message);
    const buckets = new Map<string, SalesPoint>();
    for (const row of (data ?? []) as Row[]) {
      const date = String(row.created_at).slice(0, 10);
      const point = buckets.get(date) ?? { date, orders: 0, packages: 0, revenue: 0 };
      point.orders += 1;
      point.packages += Number(row.quantity);
      if (row.payment_status === "PAID") point.revenue += Number(row.total_price);
      buckets.set(date, point);
    }
    return [...buckets.values()].sort((a, b2) => a.date.localeCompare(b2.date));
  }

  async countOrders(sessionId: string): Promise<number> {
    const { count, error } = await this.db()
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("session_id", sessionId)
      .neq("order_status", "CANCELLED");
    if (error) throw new Error(error.message);
    return count ?? 0;
  }

  private async log(actor: Actor, action: string, description: string) {
    await this.db().from("admin_activity_logs").insert({
      id: randomUUID(),
      admin_id: actor.id,
      actor_label: actor.label,
      action,
      description,
      created_at: now(),
    });
  }

  async updateProduct(input: ProductInput, actor: Actor): Promise<Product> {
    const product = await this.getProduct();
    const { error } = await this.db()
      .from("products")
      .update({
        name: input.name,
        description: input.description,
        price: input.price,
        image_url: input.imageUrl,
        is_active: input.isActive,
        updated_at: now(),
      })
      .eq("id", product.id);
    if (error) throw new Error(error.message);
    await this.log(actor, "product.updated", `Produk diperbarui: ${input.name}, harga Rp${input.price}.`);
    return this.getProduct();
  }

  async updatePaymentConfig(
    input: { qrisImageUrl: string; paymentInstructions: string },
    actor: Actor
  ): Promise<PaymentConfig> {
    const { error } = await this.db()
      .from("payment_config")
      .update({
        qris_image_url: input.qrisImageUrl,
        payment_instructions: input.paymentInstructions,
        updated_at: now(),
        updated_by: actor.id,
      })
      .eq("id", "default");
    if (error) throw new Error(error.message);
    await this.log(actor, "qris.updated", "Konfigurasi QRIS diperbarui. Pesanan lama tetap memakai snapshot QRIS sebelumnya.");
    return this.getPaymentConfig();
  }

  async updateSettings(input: SettingsInput, actor: Actor): Promise<AppSettings> {
    const entries: Array<[string, string]> = [
      ["owner_whatsapp_numbers", input.ownerWhatsappNumbers],
      ["reservation_minutes", String(input.reservationMinutes)],
      ["payment_followup_minutes", String(input.paymentFollowupMinutes)],
      ["auto_close_on_full", String(input.autoCloseOnFull)],
      ["default_min_quantity", String(input.defaultMinQuantity)],
      ["whatsapp_enabled", String(input.whatsappEnabled)],
      ["max_proof_size_mb", String(input.maxProofSizeMb)],
      ["order_prefix", input.orderPrefix],
    ];
    const { error } = await this.db().from("app_settings").upsert(
      entries.map(([key, value]) => ({
        setting_key: key,
        setting_value: value,
        updated_at: now(),
        updated_by: actor.id,
      })),
      { onConflict: "setting_key" }
    );
    if (error) throw new Error(error.message);
    await this.log(actor, "settings.updated", "Pengaturan aplikasi diperbarui.");
    return this.getSettings();
  }

  async createSession(input: SessionInput, actor: Actor): Promise<OrderSession> {
    const { data, error } = await this.db()
      .from("order_sessions")
      .insert({
        session_date: input.sessionDate,
        max_quantity: input.maxQuantity,
        is_open: input.isOpen,
        manual_closed: !input.isOpen,
        closed_reason: input.isOpen ? null : "MANUAL",
        pickup_start: input.pickupStart,
        pickup_end: input.pickupEnd,
        pickup_location: input.pickupLocation,
        pickup_floor: input.pickupFloor,
        pickup_notes: input.pickupNotes,
        min_quantity: input.minQuantity,
        auto_close_on_full: input.autoCloseOnFull,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    const session = mapSession(data as Row);
    await this.log(actor, "session.created", `Sesi ${input.sessionDate} dibuat (kuota ${input.maxQuantity}).`);
    return session;
  }

  async updateSession(id: string, input: SessionInput, actor: Actor): Promise<OrderSession> {
    const existing = await this.fetchSession(id);
    if (!existing) throw new Error("Sesi tidak ditemukan.");
    if (input.maxQuantity < existing.reservedQuantity) {
      throw new Error(`Kuota tidak boleh lebih kecil dari jumlah terpesan (${existing.reservedQuantity} bungkus).`);
    }
    const { error } = await this.db()
      .from("order_sessions")
      .update({
        session_date: input.sessionDate,
        max_quantity: input.maxQuantity,
        pickup_start: input.pickupStart,
        pickup_end: input.pickupEnd,
        pickup_location: input.pickupLocation,
        pickup_floor: input.pickupFloor,
        pickup_notes: input.pickupNotes,
        min_quantity: input.minQuantity,
        auto_close_on_full: input.autoCloseOnFull,
        is_open: input.isOpen,
        manual_closed: !input.isOpen,
        closed_reason: input.isOpen ? null : "MANUAL",
        updated_at: now(),
      })
      .eq("id", id);
    if (error) throw new Error(error.message);
    must(await this.db().rpc("ceplerck_sync_session", { p_session_id: id }));
    await this.log(actor, "session.updated", `Sesi ${input.sessionDate} diperbarui.`);
    return (await this.fetchSession(id))!;
  }

  async setSessionOpen(id: string, open: boolean, reason: string | null, actor: Actor): Promise<OrderSession> {
    const session = await this.fetchSession(id);
    if (!session) throw new Error("Sesi tidak ditemukan.");
    if (open && session.reservedQuantity >= session.maxQuantity) {
      throw new Error("Kuota sesi ini sudah penuh. Tambah kuota terlebih dahulu.");
    }
    const { error } = await this.db()
      .from("order_sessions")
      .update({
        is_open: open,
        manual_closed: !open,
        closed_reason: open ? null : reason ?? "MANUAL",
        updated_at: now(),
      })
      .eq("id", id);
    if (error) throw new Error(error.message);
    if (open) must(await this.db().rpc("ceplerck_sync_session", { p_session_id: id }));
    await this.log(actor, open ? "orders.opened" : "orders.closed", `Sesi ${session.sessionDate}: ${open ? "dibuka" : "ditutup"}.`);
    return (await this.fetchSession(id))!;
  }

  async setActiveSession(id: string, actor: Actor): Promise<void> {
    const session = await this.fetchSession(id);
    if (!session) throw new Error("Sesi tidak ditemukan.");
    const { error } = await this.db().from("app_settings").upsert(
      {
        setting_key: "active_session_id",
        setting_value: id,
        updated_at: now(),
        updated_by: actor.id,
      },
      { onConflict: "setting_key" }
    );
    if (error) throw new Error(error.message);
    await this.log(actor, "session.activated", `Sesi aktif diubah ke ${session.sessionDate}.`);
  }

  async addPaymentProof(orderId: string, fileUrl: string): Promise<PaymentProof> {
    const order = await this.getOrderById(orderId);
    if (!order) throw new Error("Pesanan tidak ditemukan.");
    if (order.orderStatus === "CANCELLED") throw new Error("Pesanan sudah dibatalkan.");
    if (order.paymentStatus === "PAID") throw new Error("Pesanan sudah lunas.");
    const ts = now();
    await this.db()
      .from("payment_proofs")
      .update({ verification_status: "REJECTED", rejection_reason: "Diganti dengan bukti baru" })
      .eq("order_id", orderId)
      .eq("verification_status", "PENDING");
    const { data, error } = await this.db()
      .from("payment_proofs")
      .insert({
        order_id: orderId,
        file_url: fileUrl,
        uploaded_at: ts,
        verification_status: "PENDING",
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    const { error: updateError } = await this.db()
      .from("orders")
      .update({ payment_status: "PROOF_SUBMITTED", order_status: "PAYMENT_VERIFICATION", updated_at: ts })
      .eq("id", orderId);
    if (updateError) throw new Error(updateError.message);
    await this.log(
      { id: null, label: "customer" },
      "payment.proof_submitted",
      `Bukti pembayaran untuk ${order.orderNumber} diunggah.`
    );
    return mapProof(data as Row);
  }

  async markPaymentUnderReview(orderId: string, actor: Actor): Promise<OrderWithDetails> {
    const data = must(
      await this.db().rpc("ceplerck_mark_under_review", {
        p_order_id: orderId,
        p_actor_id: actor.id,
        p_actor_label: actor.label,
      })
    );
    if (!data) throw new Error("Pesanan tidak ditemukan atau tidak menunggu verifikasi.");
    return (await this.getOrderById(orderId))!;
  }

  async approvePayment(orderId: string, actor: Actor): Promise<OrderWithDetails> {
    const data = must(
      await this.db().rpc("ceplerck_approve_payment", {
        p_order_id: orderId,
        p_admin_id: actor.id,
        p_admin_name: actor.label,
      })
    );
    if (!data) throw new Error("Pembayaran tidak dapat dikonfirmasi.");
    return (await this.getOrderById(orderId))!;
  }

  async rejectPayment(orderId: string, actor: Actor, reason: string): Promise<OrderWithDetails> {
    const data = must(
      await this.db().rpc("ceplerck_reject_payment", {
        p_order_id: orderId,
        p_admin_id: actor.id,
        p_admin_name: actor.label,
        p_reason: reason,
      })
    );
    if (!data) throw new Error("Pembayaran tidak dapat ditolak.");
    return (await this.getOrderById(orderId))!;
  }

  async cancelOrder(orderId: string, actor: Actor, reason: string): Promise<OrderWithDetails> {
    const data = must(
      await this.db().rpc("ceplerck_cancel_order", {
        p_order_id: orderId,
        p_actor_id: actor.id,
        p_actor_label: actor.label,
        p_reason: reason,
      })
    );
    if (!data) throw new Error("Pesanan tidak dapat dibatalkan.");
    return (await this.getOrderById(orderId))!;
  }

  async updateOrderStatus(
    orderId: string,
    status: "PREPARING" | "READY_FOR_PICKUP" | "COMPLETED" | "PAYMENT_CONFIRMED",
    actor: Actor
  ): Promise<OrderWithDetails> {
    const data = must(
      await this.db().rpc("ceplerck_update_order_status", {
        p_order_id: orderId,
        p_status: status,
        p_actor_id: actor.id,
        p_actor_label: actor.label,
      })
    );
    if (!data) throw new Error("Status pesanan tidak dapat diubah.");
    return (await this.getOrderById(orderId))!;
  }

  async getAdminByEmail(email: string): Promise<(AdminUser & { passwordHash?: string }) | null> {
    const { data, error } = await this.db()
      .from("admin_users")
      .select("*")
      .ilike("email", email)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const row = data as Row;
    return {
      id: String(row.id),
      authUserId: row.auth_user_id ? String(row.auth_user_id) : null,
      email: String(row.email),
      name: String(row.name),
      role: row.role as AdminUser["role"],
    };
  }

  async getAdminByAuthId(authId: string): Promise<AdminUser | null> {
    const { data, error } = await this.db()
      .from("admin_users")
      .select("*")
      .eq("auth_user_id", authId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const row = data as Row;
    return {
      id: String(row.id),
      authUserId: String(row.auth_user_id),
      email: String(row.email),
      name: String(row.name),
      role: row.role as AdminUser["role"],
    };
  }

  async linkAdminAuthUser(email: string, authId: string): Promise<void> {
    await this.db().from("admin_users").update({ auth_user_id: authId }).ilike("email", email);
  }

  async logActivity(adminId: string | null, actorLabel: string, action: string, description: string) {
    await this.db().from("admin_activity_logs").insert({
      id: randomUUID(),
      admin_id: adminId,
      actor_label: actorLabel,
      action,
      description,
      created_at: now(),
    });
  }

  async listActivity(limit: number): Promise<AdminActivityLog[]> {
    const { data, error } = await this.db()
      .from("admin_activity_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(Math.min(limit, 500));
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map((row) => ({
      id: String(row.id),
      adminId: row.admin_id ? String(row.admin_id) : null,
      actorLabel: String(row.actor_label),
      action: String(row.action),
      description: String(row.description),
      createdAt: String(row.created_at),
    }));
  }

  async recordWhatsAppMessage(input: {
    orderId?: string | null;
    phoneNumber: string;
    messageType: string;
    direction: "INBOUND" | "OUTBOUND";
    messageId?: string | null;
    deliveryStatus?: string;
    body: string;
  }) {
    await this.db().from("whatsapp_messages").insert({
      order_id: input.orderId ?? null,
      phone_number: input.phoneNumber,
      message_type: input.messageType,
      direction: input.direction,
      message_id: input.messageId ?? null,
      delivery_status: input.deliveryStatus ?? (input.direction === "INBOUND" ? "received" : "queued"),
      body: input.body ?? "",
      created_at: now(),
    });
  }

  async updateWhatsAppDelivery(messageId: string, status: string) {
    await this.db().from("whatsapp_messages").update({ delivery_status: status }).eq("message_id", messageId);
  }

  async listWhatsAppMessages(limit: number): Promise<WhatsAppMessage[]> {
    const { data, error } = await this.db()
      .from("whatsapp_messages")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(Math.min(limit, 500));
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map((row) => ({
      id: String(row.id),
      orderId: row.order_id ? String(row.order_id) : null,
      phoneNumber: String(row.phone_number),
      messageType: String(row.message_type),
      direction: row.direction as WhatsAppMessage["direction"],
      messageId: row.message_id ? String(row.message_id) : null,
      deliveryStatus: String(row.delivery_status),
      body: String(row.body),
      createdAt: String(row.created_at),
    }));
  }

  async markWebhookEvent(id: string): Promise<boolean> {
    const { error } = await this.db().from("webhook_events").insert({ id, created_at: now() });
    if (error) {
      if (error.code === "23505") return false;
      throw new Error(error.message);
    }
    return true;
  }

  async getWhatsAppSession(phone: string): Promise<WhatsAppSessionState | null> {
    const { data, error } = await this.db()
      .from("whatsapp_sessions")
      .select("state, context")
      .eq("phone_number", phone)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const row = data as Row;
    const context = typeof row.context === "object" && row.context ? (row.context as Record<string, unknown>) : {};
    return { state: String(row.state), context };
  }

  async setWhatsAppSession(phone: string, state: string, context: Record<string, unknown>) {
    const { error } = await this.db().from("whatsapp_sessions").upsert(
      { phone_number: phone, state, context, updated_at: now() },
      { onConflict: "phone_number" }
    );
    if (error) throw new Error(error.message);
  }

  async getMessageConfig(): Promise<MessageConfig> {
    const rows = must(await this.db().from("app_settings").select("setting_key, setting_value")) as Row[];
    return resolveConfig(new Map(rows.map((row) => [String(row.setting_key), String(row.setting_value ?? "")])));
  }

  async saveMessageTemplates(
    input: { templates: Record<string, string>; enabled: Record<string, boolean> },
    actor: Actor
  ): Promise<MessageConfig> {
    const ts = now();
    const upserts = MESSAGE_KEYS.flatMap((key) => {
      const value = (input.templates[key] ?? "").trim();
      return [
        {
          setting_key: settingKeyFor(key),
          setting_value: value === DEFAULT_MESSAGES[key] ? "" : value.slice(0, 2000),
          updated_at: ts,
          updated_by: actor.id,
        },
        {
          setting_key: enabledKeyFor(key),
          setting_value: input.enabled[key] === false ? "0" : "1",
          updated_at: ts,
          updated_by: actor.id,
        },
      ];
    });
    const { error } = await this.db().from("app_settings").upsert(upserts, { onConflict: "setting_key" });
    if (error) throw new Error(error.message);
    await this.log(actor, "messages.updated", "Teks pesan bot diperbarui.");
    return this.getMessageConfig();
  }

  async getOrdersForPickupReminder(sessionDate: string): Promise<OrderWithDetails[]> {
    const { data, error } = await this.db()
      .from("orders")
      .select("*, order_sessions!inner(session_date)")
      .eq("order_sessions.session_date", sessionDate)
      .eq("payment_status", "PAID")
      .in("order_status", ["PAYMENT_CONFIRMED", "PREPARING", "READY_FOR_PICKUP"]);
    if (error) throw new Error(error.message);
    const candidates = ((data ?? []) as Row[]).map(mapOrder);
    if (candidates.length === 0) return [];

    const { data: sent, error: sentError } = await this.db()
      .from("whatsapp_messages")
      .select("order_id")
      .eq("message_type", "pickup_reminder")
      .gte("created_at", `${sessionDate}T00:00:00`)
      .lt("created_at", `${sessionDate}T23:59:59.999`);
    if (sentError) throw new Error(sentError.message);
    const already = new Set(((sent ?? []) as Row[]).map((row) => String(row.order_id)));
    const out: OrderWithDetails[] = [];
    for (const order of candidates) {
      if (already.has(order.id)) continue;
      const full = await this.getOrderById(order.id);
      if (full) out.push(full);
    }
    return out;
  }

  async expireReservations(): Promise<number> {
    const data = must(await this.db().rpc("ceplerck_expire_reservations"));
    return Number(data ?? 0);
  }

  async getOrdersForFollowup(): Promise<Order[]> {
    const settings = await this.fetchSettings();
    const threshold = new Date(Date.now() - settings.paymentFollowupMinutes * 60_000).toISOString();
    const { data, error } = await this.db()
      .from("orders")
      .select("*")
      .in("payment_status", ["UNPAID", "PROOF_SUBMITTED", "UNDER_REVIEW", "REJECTED"])
      .not("order_status", "in", '("CANCELLED","COMPLETED")')
      .lt("followup_count", 3)
      .gt("reservation_expires_at", now())
      .lte("created_at", threshold)
      .or(`last_followup_at.is.null,last_followup_at.lte.${threshold}`)
      .limit(50);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Row[]).map(mapOrder);
  }

  async markFollowup(orderId: string): Promise<void> {
    const { data, error } = await this.db().from("orders").select("followup_count").eq("id", orderId).maybeSingle();
    if (error) throw new Error(error.message);
    await this.db()
      .from("orders")
      .update({
        last_followup_at: now(),
        followup_count: Number((data as Row | null)?.followup_count ?? 0) + 1,
        updated_at: now(),
      })
      .eq("id", orderId);
  }

  async findLatestOrderByPhone(phone: string): Promise<OrderWithDetails | null> {
    const { data, error } = await this.db()
      .from("orders")
      .select("id")
      .eq("whatsapp_number", phone)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return this.getOrderById(String((data as Row).id));
  }
}

export const supabaseStore = new SupabaseStore();
