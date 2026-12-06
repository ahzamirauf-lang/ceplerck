import { DatabaseSync } from "node:sqlite";
import { randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { hashPassword } from "@/lib/security/password";
import { todayInJakarta, tomorrowInJakarta } from "@/lib/format";
import {
  DEFAULT_MESSAGES,
  MESSAGE_KEYS,
  enabledKeyFor,
  resolveConfig,
  settingKeyFor,
  type MessageConfig,
} from "@/lib/whatsapp/templates";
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
import type {
  Actor,
  CreateOrderResult,
  DataStore,
  ProductInput,
  SessionInput,
  SettingsInput,
  WhatsAppSessionState,
} from "@/lib/store/types";
import { getAdminDevPassword, env } from "@/lib/env";

const ORDER_STATUS_ACTIVE = `o.order_status <> 'CANCELLED' AND o.payment_status <> 'EXPIRED'`;

const ORDER_COLUMNS = `
  o.id, o.order_number AS orderNumber, o.session_id AS sessionId,
  o.customer_name AS customerName, o.major, o.whatsapp_number AS whatsappNumber,
  o.quantity, o.notes, o.unit_price_snapshot AS unitPriceSnapshot,
  o.total_price AS totalPrice, o.payment_status AS paymentStatus,
  o.order_status AS orderStatus, o.reservation_expires_at AS reservationExpiresAt,
  o.tracking_token AS trackingToken, o.qris_image_url_snapshot AS qrisImageUrlSnapshot,
  o.payment_instructions_snapshot AS paymentInstructionsSnapshot,
  o.idempotency_key AS idempotencyKey, o.paid_at AS paidAt,
  o.cancelled_at AS cancelledAt, o.cancellation_reason AS cancellationReason,
  o.last_followup_at AS lastFollowupAt, o.followup_count AS followupCount,
  o.created_at AS createdAt, o.updated_at AS updatedAt
`;

const SESSION_COLUMNS = `
  s.id, s.session_date AS sessionDate, s.max_quantity AS maxQuantity,
  s.reserved_quantity AS reservedQuantity, s.is_open AS isOpen,
  s.manual_closed AS manualClosed, s.closed_reason AS closedReason,
  s.pickup_start AS pickupStart, s.pickup_end AS pickupEnd,
  s.pickup_location AS pickupLocation, s.pickup_floor AS pickupFloor,
  s.pickup_notes AS pickupNotes, s.min_quantity AS minQuantity,
  s.auto_close_on_full AS autoCloseOnFull, s.created_at AS createdAt,
  s.updated_at AS updatedAt
`;

const PRODUCT_COLUMNS = `
  id, name, description, price, image_url AS imageUrl, is_active AS isActive,
  created_at AS createdAt, updated_at AS updatedAt
`;

type Row = Record<string, unknown>;
const now = () => new Date().toISOString();

function asBool(value: unknown): boolean {
  return Number(value) === 1 || value === true;
}

function mapOrder(row: Row): Order {
  return {
    id: String(row.id),
    orderNumber: String(row.orderNumber),
    sessionId: String(row.sessionId),
    customerName: String(row.customerName),
    major: String(row.major),
    whatsappNumber: String(row.whatsappNumber),
    quantity: Number(row.quantity),
    notes: String(row.notes ?? ""),
    unitPriceSnapshot: Number(row.unitPriceSnapshot),
    totalPrice: Number(row.totalPrice),
    paymentStatus: row.paymentStatus as Order["paymentStatus"],
    orderStatus: row.orderStatus as Order["orderStatus"],
    reservationExpiresAt: String(row.reservationExpiresAt),
    trackingToken: String(row.trackingToken),
    qrisImageUrlSnapshot: String(row.qrisImageUrlSnapshot ?? ""),
    paymentInstructionsSnapshot: String(row.paymentInstructionsSnapshot ?? ""),
    idempotencyKey: row.idempotencyKey ? String(row.idempotencyKey) : null,
    paidAt: row.paidAt ? String(row.paidAt) : null,
    cancelledAt: row.cancelledAt ? String(row.cancelledAt) : null,
    cancellationReason: row.cancellationReason ? String(row.cancellationReason) : null,
    lastFollowupAt: row.lastFollowupAt ? String(row.lastFollowupAt) : null,
    followupCount: Number(row.followupCount ?? 0),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

function mapSession(row: Row): OrderSession {
  return {
    id: String(row.id),
    sessionDate: String(row.sessionDate),
    maxQuantity: Number(row.maxQuantity),
    reservedQuantity: Number(row.reservedQuantity),
    isOpen: asBool(row.isOpen),
    manualClosed: asBool(row.manualClosed),
    closedReason: row.closedReason ? String(row.closedReason) : null,
    pickupStart: String(row.pickupStart),
    pickupEnd: String(row.pickupEnd),
    pickupLocation: String(row.pickupLocation),
    pickupFloor: String(row.pickupFloor ?? ""),
    pickupNotes: String(row.pickupNotes ?? ""),
    minQuantity: Number(row.minQuantity ?? 1),
    autoCloseOnFull: asBool(row.autoCloseOnFull),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

function mapProof(row: Row): PaymentProof {
  return {
    id: String(row.id),
    orderId: String(row.orderId),
    fileUrl: String(row.fileUrl),
    uploadedAt: String(row.uploadedAt),
    verificationStatus: row.verificationStatus as PaymentProof["verificationStatus"],
    rejectionReason: row.rejectionReason ? String(row.rejectionReason) : null,
    verifiedBy: row.verifiedBy ? String(row.verifiedBy) : null,
    verifiedAt: row.verifiedAt ? String(row.verifiedAt) : null,
  };
}

function mapProduct(row: Row): Product {
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description),
    price: Number(row.price),
    imageUrl: String(row.imageUrl ?? ""),
    isActive: asBool(row.isActive),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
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

function mapPaymentConfig(row: Row | undefined): PaymentConfig {
  if (!row) {
    return {
      id: "default",
      qrisImageUrl: "",
      paymentInstructions: "",
      updatedAt: now(),
      updatedBy: null,
    };
  }
  return {
    id: String(row.id),
    qrisImageUrl: String(row.qris_image_url ?? ""),
    paymentInstructions: String(row.payment_instructions ?? ""),
    updatedAt: String(row.updated_at),
    updatedBy: row.updated_by ? String(row.updated_by) : null,
  };
}

function mapAdmin(row: Row): AdminUser & { passwordHash?: string } {
  return {
    id: String(row.id),
    authUserId: row.auth_user_id ? String(row.auth_user_id) : null,
    email: String(row.email),
    name: String(row.name),
    role: row.role as AdminUser["role"],
    passwordHash: row.password_hash ? String(row.password_hash) : undefined,
  };
}

const globalForDb = globalThis as unknown as {
  __ceplerckDb?: DatabaseSync;
  __ceplerckDbInit?: boolean;
};

function dbFile(): string {
  const custom = env("CEPLERCK_DB_PATH");
  if (custom) return custom;
  const dir = path.join(process.cwd(), ".data");
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, "ceplerck.db");
}

function getDb(): DatabaseSync {
  if (globalForDb.__ceplerckDb) return globalForDb.__ceplerckDb;
  const db = new DatabaseSync(dbFile());
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  createSchema(db);
  seed(db);
  globalForDb.__ceplerckDb = db;
  return db;
}

function createSchema(db: DatabaseSync) {
  db.exec(`
  CREATE TABLE IF NOT EXISTS admin_users (
    id TEXT PRIMARY KEY,
    auth_user_id TEXT UNIQUE,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('owner','admin','staff')),
    password_hash TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price INTEGER NOT NULL CHECK (price >= 0),
    image_url TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_sessions (
    id TEXT PRIMARY KEY,
    session_date TEXT NOT NULL,
    max_quantity INTEGER NOT NULL CHECK (max_quantity > 0),
    reserved_quantity INTEGER NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
    is_open INTEGER NOT NULL DEFAULT 1,
    manual_closed INTEGER NOT NULL DEFAULT 0,
    closed_reason TEXT,
    pickup_start TEXT NOT NULL,
    pickup_end TEXT NOT NULL,
    pickup_location TEXT NOT NULL,
    pickup_floor TEXT NOT NULL DEFAULT '',
    pickup_notes TEXT NOT NULL DEFAULT '',
    min_quantity INTEGER NOT NULL DEFAULT 1 CHECK (min_quantity >= 1),
    auto_close_on_full INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_counters (
    year INTEGER PRIMARY KEY,
    last_value INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    order_number TEXT NOT NULL UNIQUE,
    session_id TEXT NOT NULL REFERENCES order_sessions(id),
    customer_name TEXT NOT NULL,
    major TEXT NOT NULL,
    whatsapp_number TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    notes TEXT NOT NULL DEFAULT '',
    unit_price_snapshot INTEGER NOT NULL CHECK (unit_price_snapshot >= 0),
    total_price INTEGER NOT NULL CHECK (total_price >= 0),
    payment_status TEXT NOT NULL DEFAULT 'UNPAID',
    order_status TEXT NOT NULL DEFAULT 'AWAITING_PAYMENT',
    reservation_expires_at TEXT NOT NULL,
    tracking_token TEXT NOT NULL,
    qris_image_url_snapshot TEXT NOT NULL DEFAULT '',
    payment_instructions_snapshot TEXT NOT NULL DEFAULT '',
    idempotency_key TEXT UNIQUE,
    paid_at TEXT,
    cancelled_at TEXT,
    cancellation_reason TEXT,
    last_followup_at TEXT,
    followup_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_orders_session ON orders(session_id);
  CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(whatsapp_number);
  CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(order_status, payment_status);
  CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);

  CREATE TABLE IF NOT EXISTS payment_proofs (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    file_url TEXT NOT NULL,
    uploaded_at TEXT NOT NULL,
    verification_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING','APPROVED','REJECTED')),
    rejection_reason TEXT,
    verified_by TEXT,
    verified_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_proofs_order ON payment_proofs(order_id);

  CREATE TABLE IF NOT EXISTS payment_config (
    id TEXT PRIMARY KEY,
    qris_image_url TEXT NOT NULL DEFAULT '',
    payment_instructions TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    updated_by TEXT
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    updated_by TEXT
  );

  CREATE TABLE IF NOT EXISTS whatsapp_messages (
    id TEXT PRIMARY KEY,
    order_id TEXT,
    phone_number TEXT NOT NULL,
    message_type TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('INBOUND','OUTBOUND')),
    message_id TEXT,
    delivery_status TEXT NOT NULL DEFAULT 'queued',
    body TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_wa_messages_created ON whatsapp_messages(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_wa_message_id ON whatsapp_messages(message_id);

  CREATE TABLE IF NOT EXISTS whatsapp_sessions (
    phone_number TEXT PRIMARY KEY,
    state TEXT NOT NULL DEFAULT 'IDLE',
    context TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS webhook_events (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_activity_logs (
    id TEXT PRIMARY KEY,
    admin_id TEXT,
    actor_label TEXT NOT NULL DEFAULT 'system',
    action TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_activity_created ON admin_activity_logs(created_at DESC);
  `);
}

function seed(db: DatabaseSync) {
  const productCount = db.prepare("SELECT COUNT(*) AS c FROM products").get() as Row;
  if (Number(productCount.c) === 0) {
    const ts = now();
    db.prepare(
      `INSERT INTO products (id, name, description, price, image_url, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      randomUUID(),
      "Ayam Geprek + Nasi",
      "Ayam crispy yang digeprek dengan sambal bawang pedas nampol, disajikan bersama nasi hangat, lalapan, dan kerupuk. Dibuat fresh setiap pagi oleh dapur GEPRRREK.",
      15000,
      "/brand/product-placeholder.svg",
      ts,
      ts
    );
  }

  const sessionCount = db.prepare("SELECT COUNT(*) AS c FROM order_sessions").get() as Row;
  let firstSessionId: string | null = null;
  if (Number(sessionCount.c) === 0) {
    firstSessionId = randomUUID();
    const ts = now();
    db.prepare(
      `INSERT INTO order_sessions
       (id, session_date, max_quantity, reserved_quantity, is_open, manual_closed, closed_reason,
        pickup_start, pickup_end, pickup_location, pickup_floor, pickup_notes, min_quantity,
        auto_close_on_full, created_at, updated_at)
       VALUES (?, ?, 50, 0, 1, 0, NULL, '09:00', '09:30', ?, ?, ?, 1, 1, ?, ?)`
    ).run(
      firstSessionId,
      tomorrowInJakarta(),
      "BINUS University Bandung",
      "Lantai 5",
      "Temui tim GEPRRREK di area lobi lantai 5. Tunjukkan nomor pesanan dan bukti pembayaran.",
      ts,
      ts
    );
  }

  const settingsCount = db.prepare("SELECT COUNT(*) AS c FROM app_settings").get() as Row;
  if (Number(settingsCount.c) === 0) {
    const ts = now();
    const insert = db.prepare(
      "INSERT INTO app_settings (setting_key, setting_value, updated_at, updated_by) VALUES (?, ?, ?, NULL)"
    );
    const entries: Array<[string, string]> = [
      ["owner_whatsapp_numbers", env("WHATSAPP_OWNER_NUMBER", "6281234567890")],
      ["reservation_minutes", "60"],
      ["payment_followup_minutes", "30"],
      ["auto_close_on_full", "true"],
      ["default_min_quantity", "1"],
      ["whatsapp_enabled", "true"],
      ["max_proof_size_mb", "5"],
      ["order_prefix", "CLP"],
    ];
    if (firstSessionId) entries.push(["active_session_id", firstSessionId]);
    else {
      const active = db.prepare("SELECT id FROM order_sessions ORDER BY session_date ASC LIMIT 1").get() as Row | undefined;
      if (active) entries.push(["active_session_id", String(active.id)]);
    }
    for (const [key, value] of entries) insert.run(key, value, ts);
  }

  const adminCount = db.prepare("SELECT COUNT(*) AS c FROM admin_users").get() as Row;
  if (Number(adminCount.c) === 0) {
    const email = env("ADMIN_EMAIL", "owner@ceplerck.id").toLowerCase();
    db.prepare(
      `INSERT INTO admin_users (id, auth_user_id, email, name, role, password_hash, created_at)
       VALUES (?, NULL, ?, ?, 'owner', ?, ?)`
    ).run(
      randomUUID(),
      email,
      env("ADMIN_NAME", "Owner GEPRRREK"),
      hashPassword(getAdminDevPassword()),
      now()
    );
  }

  const configCount = db.prepare("SELECT COUNT(*) AS c FROM payment_config").get() as Row;
  if (Number(configCount.c) === 0) {
    db.prepare(
      `INSERT INTO payment_config (id, qris_image_url, payment_instructions, updated_at, updated_by)
       VALUES ('default', '', ?, ?, NULL)`
    ).run(
      [
        "1. Buka aplikasi e-wallet atau m-banking yang mendukung QRIS.",
        "2. Scan gambar QRIS di halaman pembayaran.",
        "3. Masukkan nominal pembayaran sesuai total pesanan (QRIS statis tidak mengisi nominal otomatis).",
        "4. Simpan bukti pembayaran lalu unggah melalui tombol Upload Bukti Pembayaran.",
        "5. Pembayaran diverifikasi manual oleh admin GEPRRREK.",
      ].join("\n"),
      now()
    );
  }
}

function tx<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback failures
    }
    throw error;
  }
}

class SqliteStore implements DataStore {
  readonly mode = "local" as const;

  private db() {
    return getDb();
  }

  private settings(): AppSettings {
    const rows = this.db().prepare("SELECT setting_key, setting_value FROM app_settings").all() as Row[];
    return mapSettings(rows);
  }

  private sessionById(id: string): OrderSession | null {
    const row = this.db()
      .prepare(`SELECT ${SESSION_COLUMNS} FROM order_sessions s WHERE s.id = ?`)
      .get(id) as Row | undefined;
    return row ? mapSession(row) : null;
  }

  private activeSession(settings = this.settings()): OrderSession | null {
    if (settings.activeSessionId) {
      const s = this.sessionById(settings.activeSessionId);
      if (s) return s;
    }
    const row = this.db()
      .prepare(
        `SELECT ${SESSION_COLUMNS} FROM order_sessions s
         WHERE s.session_date >= ? ORDER BY s.session_date ASC, s.created_at ASC LIMIT 1`
      )
      .get(todayInJakarta()) as Row | undefined;
    return row ? mapSession(row) : null;
  }

  private syncSessionCapacity(sessionId: string) {
    const db = this.db();
    const totals = db
      .prepare(
        `SELECT COALESCE(SUM(o.quantity), 0) AS reserved, COUNT(*) AS orders
         FROM orders o WHERE o.session_id = ? AND ${ORDER_STATUS_ACTIVE}`
      )
      .get(sessionId) as Row;
    const reserved = Number(totals.reserved);
    const session = db.prepare("SELECT * FROM order_sessions WHERE id = ?").get(sessionId) as Row | undefined;
    if (!session) return;
    let isOpen = asBool(session.is_open);
    let closedReason = session.closed_reason ? String(session.closed_reason) : null;
    const manualClosed = asBool(session.manual_closed);
    const autoClose = asBool(session.auto_close_on_full);

    if (autoClose && !manualClosed && reserved >= Number(session.max_quantity)) {
      isOpen = false;
      closedReason = "QUOTA_FULL";
    } else if (!manualClosed && closedReason === "QUOTA_FULL" && reserved < Number(session.max_quantity)) {
      isOpen = true;
      closedReason = null;
    }

    db.prepare(
      `UPDATE order_sessions
       SET reserved_quantity = ?, is_open = ?, closed_reason = ?, updated_at = ?
       WHERE id = ?`
    ).run(reserved, isOpen ? 1 : 0, closedReason, now(), sessionId);
  }

  private expireInternal(): number {
    const db = this.db();
    const ts = now();
    const expired = db
      .prepare(
        `SELECT id, session_id AS sessionId FROM orders
         WHERE reservation_expires_at <= ?
           AND payment_status NOT IN ('PAID','EXPIRED','REFUNDED')
           AND order_status <> 'CANCELLED'`
      )
      .all(ts) as Row[];
    if (!expired.length) return 0;
    const update = db.prepare(
      `UPDATE orders SET order_status = 'CANCELLED', payment_status = 'EXPIRED',
       cancelled_at = ?, cancellation_reason = 'Reservasi kedaluwarsa', updated_at = ?
       WHERE id = ?`
    );
    const sessionIds = new Set<string>();
    for (const row of expired) {
      update.run(ts, ts, String(row.id));
      sessionIds.add(String(row.sessionId));
    }
    for (const id of sessionIds) this.syncSessionCapacity(id);
    db.prepare(
      `INSERT INTO admin_activity_logs (id, admin_id, actor_label, action, description, created_at)
       VALUES (?, NULL, 'system', 'orders.expired', ?, ?)`
    ).run(randomUUID(), `${expired.length} pesanan kedaluwarsa, kuota dikembalikan otomatis.`, ts);
    return expired.length;
  }

  private proofsFor(orderId: string): PaymentProof[] {
    const rows = this.db()
      .prepare(
        `SELECT id, order_id AS orderId, file_url AS fileUrl, uploaded_at AS uploadedAt,
                verification_status AS verificationStatus, rejection_reason AS rejectionReason,
                verified_by AS verifiedBy, verified_at AS verifiedAt
         FROM payment_proofs WHERE order_id = ? ORDER BY uploaded_at DESC`
      )
      .all(orderId) as Row[];
    return rows.map(mapProof);
  }

  private orderRowById(id: string): Order | null {
    const row = this.db()
      .prepare(`SELECT ${ORDER_COLUMNS} FROM orders o WHERE o.id = ?`)
      .get(id) as Row | undefined;
    return row ? mapOrder(row) : null;
  }

  private withDetails(order: Order): OrderWithDetails {
    return {
      ...order,
      session: this.sessionById(order.sessionId),
      proofs: this.proofsFor(order.id),
    };
  }

  private log(actor: Actor, action: string, description: string) {
    this.db()
      .prepare(
        `INSERT INTO admin_activity_logs (id, admin_id, actor_label, action, description, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(randomUUID(), actor.id, actor.label, action, description, now());
  }

  async getProduct(): Promise<Product> {
    const row = this.db().prepare(`SELECT ${PRODUCT_COLUMNS} FROM products ORDER BY created_at ASC LIMIT 1`).get() as Row | undefined;
    if (!row) throw new Error("Produk belum dikonfigurasi.");
    return mapProduct(row);
  }

  async getPaymentConfig(): Promise<PaymentConfig> {
    const row = this.db().prepare("SELECT * FROM payment_config WHERE id = 'default'").get() as Row | undefined;
    return mapPaymentConfig(row);
  }

  async getSettings(): Promise<AppSettings> {
    return this.settings();
  }

  async getActiveSession(): Promise<OrderSession | null> {
    return this.activeSession();
  }

  async listSessions(): Promise<OrderSession[]> {
    const rows = this.db()
      .prepare(`SELECT ${SESSION_COLUMNS} FROM order_sessions s ORDER BY s.session_date DESC, s.created_at DESC`)
      .all() as Row[];
    return rows.map(mapSession);
  }

  async getSession(id: string): Promise<OrderSession | null> {
    return this.sessionById(id);
  }

  async getPublicOverview(): Promise<PublicOverview> {
    this.expireInternal();
    const [product, paymentConfig, settings] = await Promise.all([
      this.getProduct(),
      this.getPaymentConfig(),
      this.getSettings(),
    ]);
    const session = this.activeSession(settings);
    const stats = session
      ? this.computePublicStats(session)
      : {
          ordersReceived: 0,
          packagesReserved: 0,
          remaining: 0,
          maxQuantity: 0,
          isOpen: false,
          closedReason: "NO_SESSION" as string | null,
        };
    return { product, session, paymentConfig, settings, stats, mode: this.mode };
  }

  private computePublicStats(session: OrderSession) {
    const db = this.db();
    const row = db
      .prepare(
        `SELECT COUNT(*) AS orders FROM orders o
         WHERE o.session_id = ? AND o.order_status <> 'CANCELLED'`
      )
      .get(session.id) as Row;
    const reservedRow = db
      .prepare(`SELECT COALESCE(SUM(o.quantity),0) AS reserved FROM orders o WHERE o.session_id = ? AND ${ORDER_STATUS_ACTIVE}`)
      .get(session.id) as Row;
    const packagesReserved = Number(reservedRow.reserved);
    const remaining = Math.max(0, session.maxQuantity - packagesReserved);
    const pickupPassed = session.sessionDate < todayInJakarta();
    let isOpen = session.isOpen && !session.manualClosed && remaining >= session.minQuantity && !pickupPassed;
    let closedReason: string | null = null;
    if (session.manualClosed) closedReason = "MANUAL";
    else if (pickupPassed) closedReason = "NO_SESSION";
    else if (remaining < session.minQuantity) closedReason = "QUOTA_FULL";
    else if (!session.isOpen) closedReason = session.closedReason ?? "CLOSED";
    return {
      ordersReceived: Number(row.orders),
      packagesReserved,
      remaining,
      maxQuantity: session.maxQuantity,
      isOpen,
      closedReason,
    };
  }

  async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    const db = this.db();
    return tx(db, () => {
      this.expireInternal();

      const existing = db
        .prepare(`SELECT ${ORDER_COLUMNS} FROM orders o WHERE o.idempotency_key = ?`)
        .get(input.idempotencyKey) as Row | undefined;
      if (existing) {
        const order = mapOrder(existing);
        const session = this.sessionById(order.sessionId)!;
        return { order, session, reused: true };
      }

      const settings = this.settings();
      const session = this.activeSession(settings);
      if (!session) throw new Error("Belum ada sesi pemesanan yang aktif.");
      if (session.manualClosed) throw new Error("Pesanan sedang ditutup oleh admin.");
      if (!session.isOpen) {
        throw new Error(
          session.closedReason === "QUOTA_FULL"
            ? "Kuota pesanan sudah penuh."
            : "Pesanan sedang ditutup."
        );
      }
      if (session.sessionDate < todayInJakarta()) {
        throw new Error("Sesi pemesanan ini sudah lewat.");
      }
      if (input.quantity < session.minQuantity) {
        throw new Error(`Minimum pemesanan ${session.minQuantity} bungkus.`);
      }

      const reservedRow = db
        .prepare(`SELECT COALESCE(SUM(o.quantity),0) AS reserved FROM orders o WHERE o.session_id = ? AND ${ORDER_STATUS_ACTIVE}`)
        .get(session.id) as Row;
      const reserved = Number(reservedRow.reserved);
      const remaining = session.maxQuantity - reserved;
      if (input.quantity > remaining) {
        throw new Error(
          remaining <= 0
            ? "Kuota pesanan sudah penuh."
            : `Sisa kuota hanya ${remaining} bungkus.`
        );
      }

      // Accidental duplicate guard: same phone, same session, same quantity within 90s.
      const duplicate = db
        .prepare(
          `SELECT ${ORDER_COLUMNS} FROM orders o
           WHERE o.session_id = ? AND o.whatsapp_number = ? AND o.quantity = ?
             AND o.order_status <> 'CANCELLED'
             AND o.created_at >= ?
           ORDER BY o.created_at DESC LIMIT 1`
        )
        .get(session.id, input.whatsappNumber, input.quantity, new Date(Date.now() - 90_000).toISOString()) as Row | undefined;
      if (duplicate) {
        return { order: mapOrder(duplicate), session, reused: true };
      }

      const product = db.prepare("SELECT * FROM products WHERE is_active = 1 ORDER BY created_at ASC LIMIT 1").get() as Row | undefined;
      if (!product) throw new Error("Produk sedang tidak tersedia.");
      const config = mapPaymentConfig(
        db.prepare("SELECT * FROM payment_config WHERE id = 'default'").get() as Row | undefined
      );
      if (!config.qrisImageUrl || config.qrisImageUrl.includes("qris-placeholder")) {
        throw new Error("Pembayaran QRIS belum tersedia. Hubungi admin GEPRRREK.");
      }

      const year = new Date().getFullYear();
      const counter = db
        .prepare(
          `INSERT INTO order_counters (year, last_value) VALUES (?, 1)
           ON CONFLICT(year) DO UPDATE SET last_value = last_value + 1
           RETURNING last_value`
        )
        .get(year) as Row;
      const sequence = Number(counter.last_value);
      const prefix = settings.orderPrefix || "CLP";
      const orderNumber = `${prefix}-${year}-${String(sequence).padStart(4, "0")}`;

      const unitPrice = Number(product.price);
      const totalPrice = unitPrice * input.quantity;
      const ts = now();
      const id = randomUUID();
      const token = randomBytes(24).toString("base64url");
      const expiresAt = new Date(Date.now() + settings.reservationMinutes * 60_000).toISOString();

      db.prepare(
        `INSERT INTO orders
         (id, order_number, session_id, customer_name, major, whatsapp_number, quantity, notes,
          unit_price_snapshot, total_price, payment_status, order_status, reservation_expires_at,
          tracking_token, qris_image_url_snapshot, payment_instructions_snapshot, idempotency_key,
          created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNPAID', 'AWAITING_PAYMENT', ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        orderNumber,
        session.id,
        input.customerName,
        input.major,
        input.whatsappNumber,
        input.quantity,
        input.notes ?? "",
        unitPrice,
        totalPrice,
        expiresAt,
        token,
        config.qrisImageUrl,
        config.paymentInstructions,
        input.idempotencyKey,
        ts,
        ts
      );

      this.syncSessionCapacity(session.id);
      const order = this.orderRowById(id)!;
      return { order, session: this.sessionById(session.id)!, reused: false };
    });
  }

  async getOrderById(id: string): Promise<OrderWithDetails | null> {
    const order = this.orderRowById(id);
    return order ? this.withDetails(order) : null;
  }

  async getOrderByNumber(orderNumber: string, token?: string): Promise<OrderWithDetails | null> {
    if (!token) return null;
    const row = this.db()
      .prepare(`SELECT ${ORDER_COLUMNS} FROM orders o WHERE o.order_number = ? AND o.tracking_token = ?`)
      .get(orderNumber, token) as Row | undefined;
    return row ? this.withDetails(mapOrder(row)) : null;
  }

  async findOrderForTracking(orderNumber: string, phone: string): Promise<OrderWithDetails | null> {
    const row = this.db()
      .prepare(
        `SELECT ${ORDER_COLUMNS} FROM orders o
         WHERE o.order_number = ? AND o.whatsapp_number = ?
         ORDER BY o.created_at DESC LIMIT 1`
      )
      .get(orderNumber.trim().toUpperCase(), phone) as Row | undefined;
    return row ? this.withDetails(mapOrder(row)) : null;
  }

  private queryOrders(filters: OrderFilters): OrderWithDetails[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (filters.search) {
      conditions.push("(o.order_number LIKE ? OR o.customer_name LIKE ? OR o.whatsapp_number LIKE ?)");
      const term = `%${filters.search}%`;
      params.push(term, term, term);
    }
    if (filters.paymentStatus && filters.paymentStatus !== "ALL") {
      conditions.push("o.payment_status = ?");
      params.push(filters.paymentStatus);
    }
    if (filters.orderStatus && filters.orderStatus !== "ALL") {
      conditions.push("o.order_status = ?");
      params.push(filters.orderStatus);
    }
    if (filters.sessionId) {
      conditions.push("o.session_id = ?");
      params.push(filters.sessionId);
    }
    if (filters.date) {
      conditions.push("substr(o.created_at, 1, 10) = ?");
      params.push(filters.date);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 500);
    const rows = this.db()
      .prepare(`SELECT ${ORDER_COLUMNS} FROM orders o ${where} ORDER BY o.created_at DESC LIMIT ?`)
      .all(...params, limit) as Row[];
    return rows.map((row) => {
      const order = mapOrder(row);
      return { ...order, session: this.sessionById(order.sessionId), proofs: [] };
    });
  }

  async listOrders(filters: OrderFilters): Promise<OrderWithDetails[]> {
    this.expireInternal();
    return this.queryOrders(filters);
  }

  async getRecentOrders(limit: number): Promise<OrderWithDetails[]> {
    return this.queryOrders({ limit });
  }

  async getDashboardStats(sessionId?: string): Promise<DashboardStats> {
    this.expireInternal();
    const filter = sessionId ? "AND o.session_id = ?" : "";
    const params = sessionId ? [sessionId] : [];
    const totals = this.db()
      .prepare(
        `SELECT
           COUNT(*) AS totalOrders,
           COALESCE(SUM(CASE WHEN o.order_status <> 'CANCELLED' THEN o.quantity ELSE 0 END),0) AS totalPackages,
           COALESCE(SUM(CASE WHEN o.payment_status = 'PAID' THEN o.total_price ELSE 0 END),0) AS paidRevenue,
           SUM(CASE WHEN o.payment_status IN ('UNPAID','PROOF_SUBMITTED','UNDER_REVIEW','REJECTED') AND o.order_status <> 'CANCELLED' THEN 1 ELSE 0 END) AS pendingPayments,
           SUM(CASE WHEN o.payment_status = 'PAID' THEN 1 ELSE 0 END) AS confirmedPayments,
           SUM(CASE WHEN o.order_status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelledOrders,
           SUM(CASE WHEN o.payment_status IN ('PROOF_SUBMITTED','UNDER_REVIEW') THEN 1 ELSE 0 END) AS awaitingVerification
         FROM orders o WHERE 1=1 ${filter}`
      )
      .get(...params) as Row;
    const session = sessionId ? this.sessionById(sessionId) : this.activeSession();
    return {
      totalOrders: Number(totals.totalOrders ?? 0),
      totalPackages: Number(totals.totalPackages ?? 0),
      totalRevenue: Number(totals.paidRevenue ?? 0),
      paidRevenue: Number(totals.paidRevenue ?? 0),
      pendingPayments: Number(totals.pendingPayments ?? 0),
      confirmedPayments: Number(totals.confirmedPayments ?? 0),
      cancelledOrders: Number(totals.cancelledOrders ?? 0),
      awaitingVerification: Number(totals.awaitingVerification ?? 0),
      remainingCapacity: session ? Math.max(0, session.maxQuantity - this.currentReserved(session.id)) : 0,
    };
  }

  private currentReserved(sessionId: string): number {
    const row = this.db()
      .prepare(`SELECT COALESCE(SUM(o.quantity),0) AS reserved FROM orders o WHERE o.session_id = ? AND ${ORDER_STATUS_ACTIVE}`)
      .get(sessionId) as Row;
    return Number(row.reserved);
  }

  async getSalesByDay(days: number): Promise<SalesPoint[]> {
    const rows = this.db()
      .prepare(
        `SELECT substr(o.created_at, 1, 10) AS date,
                COUNT(*) AS orders,
                COALESCE(SUM(o.quantity),0) AS packages,
                COALESCE(SUM(CASE WHEN o.payment_status = 'PAID' THEN o.total_price ELSE 0 END),0) AS revenue
         FROM orders o
         WHERE o.order_status <> 'CANCELLED' AND o.created_at >= ?
         GROUP BY substr(o.created_at, 1, 10)
         ORDER BY date ASC`
      )
      .all(new Date(Date.now() - (days - 1) * 86400_000).toISOString()) as Row[];
    return rows.map((r) => ({
      date: String(r.date),
      orders: Number(r.orders),
      packages: Number(r.packages),
      revenue: Number(r.revenue),
    }));
  }

  async countOrders(sessionId: string): Promise<number> {
    const row = this.db()
      .prepare("SELECT COUNT(*) AS c FROM orders WHERE session_id = ? AND order_status <> 'CANCELLED'")
      .get(sessionId) as Row;
    return Number(row.c);
  }

  async updateProduct(input: ProductInput, actor: Actor): Promise<Product> {
    const product = await this.getProduct();
    this.db()
      .prepare(
        `UPDATE products SET name = ?, description = ?, price = ?, image_url = ?, is_active = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        input.name,
        input.description,
        input.price,
        input.imageUrl,
        input.isActive ? 1 : 0,
        now(),
        product.id
      );
    this.log(actor, "product.updated", `Produk diperbarui: ${input.name}, harga Rp${input.price}, aktif=${input.isActive}`);
    return this.getProduct();
  }

  async updatePaymentConfig(
    input: { qrisImageUrl: string; paymentInstructions: string },
    actor: Actor
  ): Promise<PaymentConfig> {
    const current = await this.getPaymentConfig();
    this.db()
      .prepare(
        `UPDATE payment_config SET qris_image_url = ?, payment_instructions = ?, updated_at = ?, updated_by = ?
         WHERE id = 'default'`
      )
      .run(input.qrisImageUrl, input.paymentInstructions, now(), actor.id);
    this.log(
      actor,
      "qris.updated",
      `QRIS ${current.qrisImageUrl !== input.qrisImageUrl ? "diganti. " : ""}Instruksi pembayaran diperbarui. Pesanan lama tetap memakai snapshot QRIS sebelumnya.`
    );
    return this.getPaymentConfig();
  }

  async updateSettings(input: SettingsInput, actor: Actor): Promise<AppSettings> {
    const db = this.db();
    const ts = now();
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
    const stmt = db.prepare(
      `INSERT INTO app_settings (setting_key, setting_value, updated_at, updated_by)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value,
         updated_at = excluded.updated_at, updated_by = excluded.updated_by`
    );
    for (const [key, value] of entries) stmt.run(key, value, ts, actor.id);
    this.log(actor, "settings.updated", "Pengaturan aplikasi diperbarui.");
    return this.settings();
  }

  async createSession(input: SessionInput, actor: Actor): Promise<OrderSession> {
    const id = randomUUID();
    const ts = now();
    this.db()
      .prepare(
        `INSERT INTO order_sessions
         (id, session_date, max_quantity, reserved_quantity, is_open, manual_closed, closed_reason,
          pickup_start, pickup_end, pickup_location, pickup_floor, pickup_notes, min_quantity,
          auto_close_on_full, created_at, updated_at)
         VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.sessionDate,
        input.maxQuantity,
        input.isOpen ? 1 : 0,
        input.isOpen ? 0 : 1,
        input.isOpen ? null : "MANUAL",
        input.pickupStart,
        input.pickupEnd,
        input.pickupLocation,
        input.pickupFloor,
        input.pickupNotes,
        input.minQuantity,
        input.autoCloseOnFull ? 1 : 0,
        ts,
        ts
      );
    this.log(actor, "session.created", `Sesi ${input.sessionDate} dibuat (kuota ${input.maxQuantity}).`);
    return this.sessionById(id)!;
  }

  async updateSession(id: string, input: SessionInput, actor: Actor): Promise<OrderSession> {
    const db = this.db();
    return tx(db, () => {
      const existing = this.sessionById(id);
      if (!existing) throw new Error("Sesi tidak ditemukan.");
      const reserved = this.currentReserved(id);
      if (input.maxQuantity < reserved) {
        throw new Error(`Kuota tidak boleh lebih kecil dari jumlah terpesan saat ini (${reserved} bungkus).`);
      }
      db.prepare(
        `UPDATE order_sessions SET session_date = ?, max_quantity = ?, pickup_start = ?, pickup_end = ?,
         pickup_location = ?, pickup_floor = ?, pickup_notes = ?, min_quantity = ?, auto_close_on_full = ?,
         is_open = ?, manual_closed = ?, closed_reason = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        input.sessionDate,
        input.maxQuantity,
        input.pickupStart,
        input.pickupEnd,
        input.pickupLocation,
        input.pickupFloor,
        input.pickupNotes,
        input.minQuantity,
        input.autoCloseOnFull ? 1 : 0,
        input.isOpen ? 1 : 0,
        input.isOpen ? 0 : 1,
        input.isOpen ? null : "MANUAL",
        now(),
        id
      );
      this.syncSessionCapacity(id);
      this.log(actor, "session.updated", `Sesi ${input.sessionDate} diperbarui.`);
      return this.sessionById(id)!;
    });
  }

  async setSessionOpen(id: string, open: boolean, reason: string | null, actor: Actor): Promise<OrderSession> {
    const db = this.db();
    return tx(db, () => {
      const session = this.sessionById(id);
      if (!session) throw new Error("Sesi tidak ditemukan.");
      if (open) {
        const reserved = this.currentReserved(id);
        if (reserved >= session.maxQuantity) {
          throw new Error("Kuota sesi ini sudah penuh. Tambah kuota terlebih dahulu.");
        }
      }
      db.prepare(
        `UPDATE order_sessions SET is_open = ?, manual_closed = ?, closed_reason = ?, updated_at = ? WHERE id = ?`
      ).run(open ? 1 : 0, open ? 0 : 1, open ? null : reason ?? "MANUAL", now(), id);
      if (open) this.syncSessionCapacity(id);
      this.log(actor, open ? "orders.opened" : "orders.closed", `Sesi ${session.sessionDate}: ${open ? "dibuka" : "ditutup"}.`);
      return this.sessionById(id)!;
    });
  }

  async setActiveSession(id: string, actor: Actor): Promise<void> {
    const session = this.sessionById(id);
    if (!session) throw new Error("Sesi tidak ditemukan.");
    this.db()
      .prepare(
        `INSERT INTO app_settings (setting_key, setting_value, updated_at, updated_by)
         VALUES ('active_session_id', ?, ?, ?)
         ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value,
           updated_at = excluded.updated_at, updated_by = excluded.updated_by`
      )
      .run(id, now(), actor.id);
    this.log(actor, "session.activated", `Sesi aktif diubah ke ${session.sessionDate}.`);
  }

  async addPaymentProof(orderId: string, fileUrl: string): Promise<PaymentProof> {
    const db = this.db();
    return tx(db, () => {
      const order = this.orderRowById(orderId);
      if (!order) throw new Error("Pesanan tidak ditemukan.");
      if (order.orderStatus === "CANCELLED") throw new Error("Pesanan sudah dibatalkan.");
      if (order.paymentStatus === "PAID") throw new Error("Pesanan sudah lunas.");
      const ts = now();
      db.prepare(
        `UPDATE payment_proofs SET verification_status = 'REJECTED',
          rejection_reason = COALESCE(rejection_reason, 'Diganti dengan bukti baru')
         WHERE order_id = ? AND verification_status = 'PENDING'`
      ).run(orderId);
      const id = randomUUID();
      db.prepare(
        `INSERT INTO payment_proofs (id, order_id, file_url, uploaded_at, verification_status)
         VALUES (?, ?, ?, ?, 'PENDING')`
      ).run(id, orderId, fileUrl, ts);
      db.prepare(
        `UPDATE orders SET payment_status = 'PROOF_SUBMITTED', order_status = 'PAYMENT_VERIFICATION',
         updated_at = ? WHERE id = ?`
      ).run(ts, orderId);
      db.prepare(
        `INSERT INTO admin_activity_logs (id, admin_id, actor_label, action, description, created_at)
         VALUES (?, NULL, 'customer', 'payment.proof_submitted', ?, ?)`
      ).run(randomUUID(), `Bukti pembayaran untuk ${order.orderNumber} diunggah.`, ts);
      const row = db
        .prepare(
          `SELECT id, order_id AS orderId, file_url AS fileUrl, uploaded_at AS uploadedAt,
                  verification_status AS verificationStatus, rejection_reason AS rejectionReason,
                  verified_by AS verifiedBy, verified_at AS verifiedAt
           FROM payment_proofs WHERE id = ?`
        )
        .get(id) as Row;
      return mapProof(row);
    });
  }

  async markPaymentUnderReview(orderId: string, actor: Actor): Promise<OrderWithDetails> {
    const order = this.orderRowById(orderId);
    if (!order) throw new Error("Pesanan tidak ditemukan.");
    if (!["PROOF_SUBMITTED", "UNDER_REVIEW"].includes(order.paymentStatus)) {
      throw new Error("Pesanan ini tidak memiliki bukti yang menunggu verifikasi.");
    }
    this.db().prepare("UPDATE orders SET payment_status = 'UNDER_REVIEW', updated_at = ? WHERE id = ?")
      .run(now(), orderId);
    this.log(actor, "payment.under_review", `Pembayaran ${order.orderNumber} sedang ditinjau.`);
    return (await this.getOrderById(orderId))!;
  }

  async approvePayment(orderId: string, actor: Actor): Promise<OrderWithDetails> {
    const db = this.db();
    return tx(db, () => {
      const order = this.orderRowById(orderId);
      if (!order) throw new Error("Pesanan tidak ditemukan.");
      if (order.paymentStatus === "PAID") return this.withDetails(order);
      if (order.orderStatus === "CANCELLED") throw new Error("Pesanan sudah dibatalkan.");
      if (!["PROOF_SUBMITTED", "UNDER_REVIEW", "REJECTED"].includes(order.paymentStatus)) {
        throw new Error("Bukti pembayaran belum tersedia.");
      }
      const ts = now();
      db.prepare(
        `UPDATE orders SET payment_status = 'PAID', order_status = 'PAYMENT_CONFIRMED',
         paid_at = ?, updated_at = ? WHERE id = ?`
      ).run(ts, ts, orderId);
      const latestProof = db.prepare(
        "SELECT id FROM payment_proofs WHERE order_id = ? ORDER BY uploaded_at DESC LIMIT 1"
      ).get(orderId) as Row | undefined;
      if (latestProof) {
        db.prepare(
          `UPDATE payment_proofs SET verification_status = 'APPROVED', verified_by = ?, verified_at = ?,
           rejection_reason = NULL WHERE id = ?`
        ).run(actor.id, ts, String(latestProof.id));
      }
      db.prepare(
        `INSERT INTO admin_activity_logs (id, admin_id, actor_label, action, description, created_at)
         VALUES (?, ?, ?, 'payment.approved', ?, ?)`
      ).run(randomUUID(), actor.id, actor.label, `Pembayaran ${order.orderNumber} dikonfirmasi.`, ts);
      this.syncSessionCapacity(order.sessionId);
      return this.withDetails(this.orderRowById(orderId)!);
    });
  }

  async rejectPayment(orderId: string, actor: Actor, reason: string): Promise<OrderWithDetails> {
    const db = this.db();
    return tx(db, () => {
      const order = this.orderRowById(orderId);
      if (!order) throw new Error("Pesanan tidak ditemukan.");
      if (order.paymentStatus === "PAID") throw new Error("Pesanan sudah lunas dan tidak dapat ditolak.");
      const ts = now();
      db.prepare(
        `UPDATE orders SET payment_status = 'REJECTED', order_status = 'AWAITING_PAYMENT', updated_at = ?
         WHERE id = ?`
      ).run(ts, orderId);
      const latestProof = db.prepare(
        "SELECT id FROM payment_proofs WHERE order_id = ? ORDER BY uploaded_at DESC LIMIT 1"
      ).get(orderId) as Row | undefined;
      if (latestProof) {
        db.prepare(
          `UPDATE payment_proofs SET verification_status = 'REJECTED', rejection_reason = ?,
           verified_by = ?, verified_at = ? WHERE id = ?`
        ).run(reason, actor.id, ts, String(latestProof.id));
      }
      db.prepare(
        `INSERT INTO admin_activity_logs (id, admin_id, actor_label, action, description, created_at)
         VALUES (?, ?, ?, 'payment.rejected', ?, ?)`
      ).run(randomUUID(), actor.id, actor.label, `Pembayaran ${order.orderNumber} ditolak: ${reason}`, ts);
      return this.withDetails(this.orderRowById(orderId)!);
    });
  }

  async cancelOrder(orderId: string, actor: Actor, reason: string): Promise<OrderWithDetails> {
    const db = this.db();
    return tx(db, () => {
      const order = this.orderRowById(orderId);
      if (!order) throw new Error("Pesanan tidak ditemukan.");
      if (order.orderStatus === "CANCELLED") return this.withDetails(order);
      if (order.orderStatus === "COMPLETED") throw new Error("Pesanan selesai tidak dapat dibatalkan.");
      const ts = now();
      const nextPayment =
        order.paymentStatus === "PAID"
          ? "REFUNDED"
          : ["UNPAID", "PROOF_SUBMITTED", "UNDER_REVIEW", "REJECTED"].includes(order.paymentStatus)
            ? "EXPIRED"
            : order.paymentStatus;
      db.prepare(
        `UPDATE orders SET order_status = 'CANCELLED', payment_status = ?, cancelled_at = ?,
         cancellation_reason = ?, updated_at = ? WHERE id = ?`
      ).run(nextPayment, ts, reason, ts, orderId);
      db.prepare(
        `INSERT INTO admin_activity_logs (id, admin_id, actor_label, action, description, created_at)
         VALUES (?, ?, ?, 'order.cancelled', ?, ?)`
      ).run(randomUUID(), actor.id, actor.label, `Pesanan ${order.orderNumber} dibatalkan: ${reason}`, ts);
      this.syncSessionCapacity(order.sessionId);
      return this.withDetails(this.orderRowById(orderId)!);
    });
  }

  async updateOrderStatus(
    orderId: string,
    status: "PREPARING" | "READY_FOR_PICKUP" | "COMPLETED" | "PAYMENT_CONFIRMED",
    actor: Actor
  ): Promise<OrderWithDetails> {
    const db = this.db();
    return tx(db, () => {
      const order = this.orderRowById(orderId);
      if (!order) throw new Error("Pesanan tidak ditemukan.");
      if (order.paymentStatus !== "PAID") throw new Error("Pesanan harus sudah lunas sebelum diproses.");
      const allowed: Record<string, string[]> = {
        PAYMENT_CONFIRMED: ["PREPARING"],
        PREPARING: ["READY_FOR_PICKUP"],
        READY_FOR_PICKUP: ["COMPLETED"],
      };
      if (order.orderStatus === status) return this.withDetails(order);
      if (!allowed[order.orderStatus]?.includes(status)) {
        throw new Error(`Tidak dapat memindahkan status ${order.orderStatus} ke ${status}.`);
      }
      db.prepare("UPDATE orders SET order_status = ?, updated_at = ? WHERE id = ?").run(status, now(), orderId);
      db.prepare(
        `INSERT INTO admin_activity_logs (id, admin_id, actor_label, action, description, created_at)
         VALUES (?, ?, ?, 'order.status_changed', ?, ?)`
      ).run(randomUUID(), actor.id, actor.label, `${order.orderNumber}: ${order.orderStatus} → ${status}`, now());
      return this.withDetails(this.orderRowById(orderId)!);
    });
  }

  async getAdminByEmail(email: string) {
    const row = this.db()
      .prepare("SELECT * FROM admin_users WHERE lower(email) = lower(?)")
      .get(email) as Row | undefined;
    return row ? mapAdmin(row) : null;
  }

  async getAdminByAuthId(authId: string): Promise<AdminUser | null> {
    const row = this.db()
      .prepare("SELECT * FROM admin_users WHERE auth_user_id = ?")
      .get(authId) as Row | undefined;
    return row ? mapAdmin(row) : null;
  }

  async linkAdminAuthUser(email: string, authId: string): Promise<void> {
    this.db()
      .prepare("UPDATE admin_users SET auth_user_id = ? WHERE lower(email) = lower(?)")
      .run(authId, email);
  }

  async logActivity(adminId: string | null, actorLabel: string, action: string, description: string) {
    this.db()
      .prepare(
        `INSERT INTO admin_activity_logs (id, admin_id, actor_label, action, description, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(randomUUID(), adminId, actorLabel, action, description, now());
  }

  async listActivity(limit: number): Promise<AdminActivityLog[]> {
    const rows = this.db()
      .prepare(
        `SELECT id, admin_id AS adminId, actor_label AS actorLabel, action, description, created_at AS createdAt
         FROM admin_activity_logs ORDER BY created_at DESC LIMIT ?`
      )
      .all(Math.min(limit, 500)) as Row[];
    return rows.map((r) => ({
      id: String(r.id),
      adminId: r.adminId ? String(r.adminId) : null,
      actorLabel: String(r.actorLabel),
      action: String(r.action),
      description: String(r.description),
      createdAt: String(r.createdAt),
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
    this.db()
      .prepare(
        `INSERT INTO whatsapp_messages
         (id, order_id, phone_number, message_type, direction, message_id, delivery_status, body, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        randomUUID(),
        input.orderId ?? null,
        input.phoneNumber,
        input.messageType,
        input.direction,
        input.messageId ?? null,
        input.deliveryStatus ?? (input.direction === "INBOUND" ? "received" : "queued"),
        input.body ?? "",
        now()
      );
  }

  async updateWhatsAppDelivery(messageId: string, status: string) {
    this.db()
      .prepare("UPDATE whatsapp_messages SET delivery_status = ? WHERE message_id = ?")
      .run(status, messageId);
  }

  async listWhatsAppMessages(limit: number): Promise<WhatsAppMessage[]> {
    const rows = this.db()
      .prepare(
        `SELECT id, order_id AS orderId, phone_number AS phoneNumber, message_type AS messageType,
                direction, message_id AS messageId, delivery_status AS deliveryStatus, body,
                created_at AS createdAt
         FROM whatsapp_messages ORDER BY created_at DESC LIMIT ?`
      )
      .all(Math.min(limit, 500)) as Row[];
    return rows.map((r) => ({
      id: String(r.id),
      orderId: r.orderId ? String(r.orderId) : null,
      phoneNumber: String(r.phoneNumber),
      messageType: String(r.messageType),
      direction: r.direction as WhatsAppMessage["direction"],
      messageId: r.messageId ? String(r.messageId) : null,
      deliveryStatus: String(r.deliveryStatus),
      body: String(r.body),
      createdAt: String(r.createdAt),
    }));
  }

  async markWebhookEvent(id: string): Promise<boolean> {
    const result = this.db()
      .prepare("INSERT OR IGNORE INTO webhook_events (id, created_at) VALUES (?, ?)")
      .run(id, now());
    return Number(result.changes) > 0;
  }

  async getWhatsAppSession(phone: string): Promise<WhatsAppSessionState | null> {
    const row = this.db()
      .prepare("SELECT state, context FROM whatsapp_sessions WHERE phone_number = ?")
      .get(phone) as Row | undefined;
    if (!row) return null;
    try {
      return { state: String(row.state), context: JSON.parse(String(row.context)) as Record<string, unknown> };
    } catch {
      return { state: String(row.state), context: {} };
    }
  }

  async setWhatsAppSession(phone: string, state: string, context: Record<string, unknown>) {
    this.db()
      .prepare(
        `INSERT INTO whatsapp_sessions (phone_number, state, context, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(phone_number) DO UPDATE SET state = excluded.state,
           context = excluded.context, updated_at = excluded.updated_at`
      )
      .run(phone, state, JSON.stringify(context ?? {}), now());
  }

  async getMessageConfig(): Promise<MessageConfig> {
    const rows = this.db().prepare("SELECT setting_key, setting_value FROM app_settings").all() as Row[];
    return resolveConfig(new Map(rows.map((row) => [String(row.setting_key), String(row.setting_value ?? "")])));
  }

  async saveMessageTemplates(
    input: { templates: Record<string, string>; enabled: Record<string, boolean> },
    actor: Actor
  ): Promise<MessageConfig> {
    const db = this.db();
    const ts = now();
    const stmt = db.prepare(
      `INSERT INTO app_settings (setting_key, setting_value, updated_at, updated_by)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value,
         updated_at = excluded.updated_at, updated_by = excluded.updated_by`
    );
    for (const key of MESSAGE_KEYS) {
      const value = (input.templates[key] ?? "").trim();
      stmt.run(settingKeyFor(key), value === DEFAULT_MESSAGES[key] ? "" : value.slice(0, 2000), ts, actor.id);
      stmt.run(enabledKeyFor(key), input.enabled[key] === false ? "0" : "1", ts, actor.id);
    }
    this.log(actor, "messages.updated", "Teks pesan bot diperbarui.");
    return this.getMessageConfig();
  }

  async getOrdersForPickupReminder(sessionDate: string): Promise<OrderWithDetails[]> {
    const rows = this.db()
      .prepare(
        `SELECT ${ORDER_COLUMNS} FROM orders o
         JOIN order_sessions s ON s.id = o.session_id
         WHERE s.session_date = ?
           AND o.payment_status = 'PAID'
           AND o.order_status IN ('PAYMENT_CONFIRMED','PREPARING','READY_FOR_PICKUP')
           AND NOT EXISTS (
             SELECT 1 FROM whatsapp_messages m
             WHERE m.order_id = o.id
               AND m.message_type = 'pickup_reminder'
               AND substr(m.created_at, 1, 10) = ?
           )`
      )
      .all(sessionDate, sessionDate) as Row[];
    return rows.map((row) => this.withDetails(mapOrder(row)));
  }

  async expireReservations(): Promise<number> {
    return tx(this.db(), () => this.expireInternal());
  }

  async getOrdersForFollowup(): Promise<Order[]> {
    const settings = this.settings();
    const threshold = new Date(Date.now() - settings.paymentFollowupMinutes * 60_000).toISOString();
    const rows = this.db()
      .prepare(
        `SELECT ${ORDER_COLUMNS} FROM orders o
         WHERE o.payment_status IN ('UNPAID','PROOF_SUBMITTED','UNDER_REVIEW','REJECTED')
           AND o.order_status NOT IN ('CANCELLED','COMPLETED')
           AND o.followup_count < 3
           AND o.reservation_expires_at > ?
           AND (o.last_followup_at IS NULL OR o.last_followup_at <= ?)
           AND o.created_at <= ?
         ORDER BY o.created_at ASC LIMIT 50`
      )
      .all(now(), threshold, threshold) as Row[];
    return rows.map(mapOrder);
  }

  async markFollowup(orderId: string): Promise<void> {
    this.db()
      .prepare(
        `UPDATE orders SET last_followup_at = ?, followup_count = followup_count + 1, updated_at = ? WHERE id = ?`
      )
      .run(now(), now(), orderId);
  }

  async findLatestOrderByPhone(phone: string): Promise<OrderWithDetails | null> {
    const row = this.db()
      .prepare(
        `SELECT ${ORDER_COLUMNS} FROM orders o WHERE o.whatsapp_number = ?
         ORDER BY o.created_at DESC LIMIT 1`
      )
      .get(phone) as Row | undefined;
    return row ? this.withDetails(mapOrder(row)) : null;
  }
}

export const sqliteStore = new SqliteStore();
