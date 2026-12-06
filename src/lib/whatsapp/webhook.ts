import { createHmac, timingSafeEqual } from "node:crypto";
import { formatRupiah, formatTime, normalizeWhatsApp, pickupLabel, todayInJakarta } from "@/lib/format";
import { getAppUrl, getWhatsAppConfig, isWhatsAppConfigured } from "@/lib/env";
import { getStore } from "@/lib/store";
import type { Order, OrderSession } from "@/types";
import { PAYMENT_STATUS_LABELS, ORDER_STATUS_LABELS } from "@/types";
import {
  downloadWhatsAppMedia,
  markWhatsAppRead,
  sendWhatsAppButtons,
  sendWhatsAppImage,
  sendWhatsAppText,
} from "@/lib/whatsapp/client";
import { getOwnerNumbers, isOwnerPhone, trackingUrl } from "@/lib/whatsapp/notifications";
import { downloadAndStoreImage } from "@/lib/storage";
import {
  approveOrderPayment,
  attachPaymentProof,
  cancelOrder,
  rejectOrderPayment,
} from "@/lib/orders/service";

export function verifyMetaSignature(rawBody: string, signature: string | null, appSecret: string): boolean {
  if (!signature || !appSecret) return false;
  const expected = `sha256=${createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex")}`;
  try {
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyWebhookToken(token: string | null): boolean {
  const expected = getWhatsAppConfig().verifyToken;
  if (!token || !expected) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function verifyBridgeSecret(secret: string | null): boolean {
  const expected = getWhatsAppConfig().bridgeSecret;
  if (!secret || !expected) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

interface WhatsAppMessage {
  id: string;
  from: string;
  type: string;
  text?: { body?: string };
  image?: { id: string; mime_type?: string; caption?: string };
  interactive?: { type: string; button_reply?: { id: string; title: string } };
  button?: { payload?: string; text?: string };
}

interface WhatsAppPayload {
  entry?: Array<{
    changes?: Array<{
      value?: {
        messages?: WhatsAppMessage[];
        statuses?: Array<{ id: string; status: string; timestamp: string }>;
      };
    }>;
  }>;
}

const ownerActor = { id: null, label: "Owner (WhatsApp)" };

async function reply(phone: string, body: string, buttons?: Array<{ id: string; title: string }>) {
  if (buttons?.length) return sendWhatsAppButtons(phone, body, buttons, { messageType: "bot_reply" });
  return sendWhatsAppText(phone, body, { messageType: "bot_reply" });
}

function parseMoney(input: string): number | null {
  const digits = input.replace(/[^0-9]/g, "");
  if (!digits) return null;
  const value = Number(digits);
  return Number.isFinite(value) ? value : null;
}

function parseDateInput(input: string): string | null {
  const value = input.trim();
  let y: number, m: number, d: number;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    [y, m, d] = value.split("-").map(Number);
  } else if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(value)) {
    const parts = value.split(/[-/]/).map(Number);
    d = parts[0];
    m = parts[1];
    y = parts[2];
  } else {
    return null;
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  const iso = date.toISOString().slice(0, 10);
  if (iso < todayInJakarta()) return null;
  return iso;
}

function parseTimeRange(input: string): { start: string; end: string } | null {
  const normalized = input.replace(/[–—]/g, "-").replace(/\s+/g, "");
  const match = normalized.match(/^(\d{1,2})[:.](\d{2})-(\d{1,2})[:.](\d{2})$/);
  if (!match) return null;
  const start = `${match[1].padStart(2, "0")}:${match[2]}`;
  const end = `${match[3].padStart(2, "0")}:${match[4]}`;
  if (start < "00:00" || start > "23:59" || end > "23:59" || end <= start) return null;
  return { start, end };
}

function sessionSummary(session: OrderSession, stats: { remaining: number; packages: number; orders: number }) {
  return [
    `Sesi: ${pickupLabel(session.sessionDate)}`,
    `Pickup: ${formatTime(session.pickupStart)}–${formatTime(session.pickupEnd)} WIB`,
    `Lokasi: ${session.pickupLocation}${session.pickupFloor ? `, ${session.pickupFloor}` : ""}`,
    `Pesanan: ${stats.orders} customer / ${stats.packages} bungkus`,
    `Sisa kuota: ${stats.remaining} dari ${session.maxQuantity}`,
  ].join("\n");
}

async function sendHelp(phone: string) {
  await reply(
    phone,
    `GEPRRREK BOT — OWNER COMMANDS\n\n` +
      `/summary — ringkasan pesanan hari ini\n` +
      `/orders — daftar pesanan terbaru\n` +
      `/price 15000 — ubah harga produk\n` +
      `/quota 100 — ubah kuota sesi aktif\n` +
      `/open — buka pesanan\n` +
      `/close — tutup pesanan\n` +
      `/qris — ganti gambar QRIS\n` +
      `/pickup — ubah jadwal & lokasi pickup\n` +
      `/help — tampilkan bantuan\n\n` +
      `Perubahan penting akan meminta konfirmasi /confirm.`
  );
}

async function sendSummary(phone: string) {
  const store = getStore();
  const session = await store.getActiveSession();
  if (!session) {
    await reply(phone, "Belum ada sesi aktif. Buat sesi baru melalui dashboard admin.");
    return;
  }
  const stats = await store.getDashboardStats(session.id);
  const publicOverview = await store.getPublicOverview();
  await reply(
    phone,
    `GEPRRREK — SUMMARY\n\n${sessionSummary(session, {
      remaining: publicOverview.stats.remaining,
      packages: publicOverview.stats.packagesReserved,
      orders: publicOverview.stats.ordersReceived,
    })}\n\n` +
      `Total pesanan: ${stats.totalOrders}\n` +
      `Total bungkus: ${stats.totalPackages}\n` +
      `Pendapatan lunas: ${formatRupiah(stats.paidRevenue)}\n` +
      `Menunggu pembayaran: ${stats.pendingPayments}\n` +
      `Perlu verifikasi: ${stats.awaitingVerification}\n` +
      `Dikonfirmasi: ${stats.confirmedPayments}\n` +
      `Dibatalkan: ${stats.cancelledOrders}\n\n` +
      `Status: ${publicOverview.stats.isOpen ? "OPEN" : "CLOSED"}\nDashboard: ${getAppUrl()}/admin`
  );
}

async function sendOrders(phone: string) {
  const store = getStore();
  const orders = await store.listOrders({ limit: 8 });
  if (!orders.length) {
    await reply(phone, "Belum ada pesanan.");
    return;
  }
  const lines = orders.map(
    (o) =>
      `#${o.orderNumber} — ${o.customerName} — ${o.quantity} bks — ${formatRupiah(o.totalPrice)} — ${PAYMENT_STATUS_LABELS[o.paymentStatus]} / ${ORDER_STATUS_LABELS[o.orderStatus]}`
  );
  await reply(phone, `GEPRRREK — ${orders.length} PESANAN TERBARU\n\n${lines.join("\n")}\n\nKelola: ${getAppUrl()}/admin/orders`);
}

async function handleOwner(phone: string, text: string) {
  const store = getStore();
  const lower = text.trim().toLowerCase();
  const state = (await store.getWhatsAppSession(phone)) ?? { state: "IDLE", context: {} };

  const clear = () => store.setWhatsAppSession(phone, "IDLE", {});

  if (state.state === "OWNER_REJECT_REASON") {
    const orderId = String(state.context.orderId ?? "");
    if (lower === "/cancel") {
      await clear();
      await reply(phone, "Penolakan dibatalkan.");
      return;
    }
    if (text.trim().length < 3) {
      await reply(phone, "Alasan penolakan minimal 3 karakter. Kirim alasan, atau /cancel untuk membatalkan.");
      return;
    }
    try {
      await rejectOrderPayment(orderId, ownerActor, text.trim());
      await clear();
      await reply(phone, "Pembayaran ditolak dan customer sudah diberi notifikasi untuk mengunggah bukti baru atau membatalkan pesanan.");
    } catch (error) {
      await clear();
      await reply(phone, `Gagal menolak pembayaran: ${error instanceof Error ? error.message : "kesalahan tidak diketahui"}`);
    }
    return;
  }

  if (state.state === "OWNER_QRIS") {
    if (lower === "/cancel" || lower === "batal") {
      await clear();
      await reply(phone, "Unggah QRIS dibatalkan. QRIS aktif tidak berubah.");
      return;
    }
    await reply(phone, "Kirim gambar QRIS sebagai foto (bukan dokumen), atau /cancel untuk membatalkan.");
    return;
  }

  if (state.state.startsWith("OWNER_PICKUP_")) {
    await handlePickupFlow(phone, text, state, clear);
    return;
  }

  if (state.state === "OWNER_CONFIRM") {
    if (lower === "/confirm" || lower === "confirm" || lower === "ya") {
      await applyOwnerAction(phone, state.context, clear);
      return;
    }
    if (lower === "/cancel" || lower === "batal") {
      await clear();
      await reply(phone, "Perubahan dibatalkan.");
      return;
    }
    await reply(phone, "Balas /confirm untuk menerapkan perubahan atau /cancel untuk membatalkan.");
    return;
  }

  if (lower === "/help" || lower === "help") return sendHelp(phone);
  if (lower === "/summary") return sendSummary(phone);
  if (lower === "/orders") return sendOrders(phone);

  if (lower === "/cancel") {
    await clear();
    await reply(phone, "Tidak ada proses yang sedang berjalan.");
    return;
  }

  if (lower.startsWith("/price")) {
    const value = parseMoney(lower.replace("/price", ""));
    if (!value || value < 1000) {
      await reply(phone, "Format: /price 15000 (minimal Rp1.000)");
      return;
    }
    const product = await store.getProduct();
    await store.setWhatsAppSession(phone, "OWNER_CONFIRM", {
      action: "price",
      payload: { price: value },
      summary: `Harga produk akan diubah dari ${formatRupiah(product.price)} menjadi ${formatRupiah(value)}. Pesanan lama tetap memakai harga snapshot mereka.`,
    });
    await reply(phone, `Konfirmasi perubahan harga\n\nProduk: ${product.name}\nHarga baru: ${formatRupiah(value)}\n\nBalas /confirm untuk menerapkan atau /cancel untuk membatalkan.`);
    return;
  }

  if (lower.startsWith("/quota")) {
    const value = parseMoney(lower.replace("/quota", ""));
    if (!value || value < 1) {
      await reply(phone, "Format: /quota 100 (minimal 1)");
      return;
    }
    const session = await store.getActiveSession();
    if (!session) {
      await reply(phone, "Belum ada sesi aktif.");
      return;
    }
    if (value < session.reservedQuantity) {
      await reply(phone, `Kuota tidak boleh lebih kecil dari jumlah terpesan (${session.reservedQuantity} bungkus).`);
      return;
    }
    await store.setWhatsAppSession(phone, "OWNER_CONFIRM", {
      action: "quota",
      payload: { maxQuantity: value },
      summary: `Kuota sesi ${session.sessionDate} akan diubah dari ${session.maxQuantity} menjadi ${value} bungkus.`,
    });
    await reply(phone, `Konfirmasi kuota\n\nSesi: ${pickupLabel(session.sessionDate)}\nKuota sekarang: ${session.maxQuantity}\nKuota baru: ${value}\n\nBalas /confirm untuk menerapkan atau /cancel untuk membatalkan.`);
    return;
  }

  if (lower === "/close" || lower === "/open") {
    const session = await store.getActiveSession();
    if (!session) {
      await reply(phone, "Belum ada sesi aktif.");
      return;
    }
    const open = lower === "/open";
    if (open && session.reservedQuantity >= session.maxQuantity) {
      await reply(phone, "Kuota sesi ini sudah penuh. Tambah kuota terlebih dahulu dengan /quota.");
      return;
    }
    await store.setWhatsAppSession(phone, "OWNER_CONFIRM", {
      action: open ? "open" : "close",
      payload: {},
      summary: `${open ? "Membuka" : "Menutup"} pesanan untuk sesi ${session.sessionDate}.`,
    });
    await reply(phone, `Konfirmasi ${open ? "buka" : "tutup"} pesanan\n\nSesi: ${pickupLabel(session.sessionDate)}\n\nBalas /confirm untuk menerapkan atau /cancel untuk membatalkan.`);
    return;
  }

  if (lower === "/qris") {
    await store.setWhatsAppSession(phone, "OWNER_QRIS", {});
    await reply(phone, "Silakan kirim gambar QRIS baru sebagai foto. Gambar akan diunggah ke storage dan dipakai untuk pesanan baru. Pesanan lama tetap memakai QRIS snapshot sebelumnya.\n\nKirim /cancel untuk membatalkan.");
    return;
  }

  if (lower === "/pickup") {
    const session = await store.getActiveSession();
    if (!session) {
      await reply(phone, "Belum ada sesi aktif.");
      return;
    }
    await store.setWhatsAppSession(phone, "OWNER_PICKUP_DATE", {
      pickup: {
        sessionDate: session.sessionDate,
        pickupStart: session.pickupStart,
        pickupEnd: session.pickupEnd,
        pickupLocation: session.pickupLocation,
        pickupFloor: session.pickupFloor,
        pickupNotes: session.pickupNotes,
      },
    });
    await reply(phone, `Ubah jadwal pickup\n\nSesi sekarang: ${pickupLabel(session.sessionDate)}\n\nLangkah 1/4 — kirim tanggal pickup (YYYY-MM-DD), contoh: ${session.sessionDate}\n\n/cancel untuk membatalkan.`);
    return;
  }

  await reply(phone, "Perintah tidak dikenali. Ketik /help untuk melihat daftar perintah owner.");
}

async function handlePickupFlow(
  phone: string,
  text: string,
  state: { state: string; context: Record<string, unknown> },
  clear: () => Promise<void>
) {
  const store = getStore();
  const pickup = { ...(state.context.pickup as Record<string, string>) };
  const lower = text.trim().toLowerCase();
  if (lower === "/cancel") {
    await clear();
    await reply(phone, "Perubahan jadwal dibatalkan.");
    return;
  }

  const saveContext = (nextState: string) =>
    store.setWhatsAppSession(phone, nextState, { pickup });

  if (state.state === "OWNER_PICKUP_DATE") {
    const date = parseDateInput(text);
    if (!date) {
      await reply(phone, "Tanggal tidak valid. Gunakan format YYYY-MM-DD dan tanggal tidak boleh lewat.");
      return;
    }
    pickup.sessionDate = date;
    await saveContext("OWNER_PICKUP_TIME");
    await reply(phone, "Langkah 2/4 — kirim jam pickup dengan format HH:MM-HH:MM, contoh: 09:00-09:30");
    return;
  }

  if (state.state === "OWNER_PICKUP_TIME") {
    const range = parseTimeRange(text);
    if (!range) {
      await reply(phone, "Format jam tidak valid. Contoh: 09:00-09:30");
      return;
    }
    pickup.pickupStart = range.start;
    pickup.pickupEnd = range.end;
    await saveContext("OWNER_PICKUP_LOCATION");
    await reply(phone, "Langkah 3/4 — kirim lokasi pickup, contoh: BINUS University Bandung");
    return;
  }

  if (state.state === "OWNER_PICKUP_LOCATION") {
    if (text.trim().length < 3) {
      await reply(phone, "Lokasi minimal 3 karakter.");
      return;
    }
    pickup.pickupLocation = text.trim();
    await saveContext("OWNER_PICKUP_FLOOR");
    await reply(phone, "Langkah 4/4 — kirim detail lantai/gedung, contoh: Lantai 5. Kirim - jika tidak ada.");
    return;
  }

  if (state.state === "OWNER_PICKUP_FLOOR") {
    pickup.pickupFloor = text.trim() === "-" ? "" : text.trim();
    await store.setWhatsAppSession(phone, "OWNER_CONFIRM", {
      action: "pickup",
      payload: { pickup },
      summary: `Pickup baru:\n${pickupLabel(pickup.sessionDate)}\n${formatTime(pickup.pickupStart)}–${formatTime(pickup.pickupEnd)} WIB\n${pickup.pickupLocation}${pickup.pickupFloor ? `, ${pickup.pickupFloor}` : ""}`,
    });
    await reply(
      phone,
      `Konfirmasi jadwal pickup\n\nTanggal: ${pickupLabel(pickup.sessionDate)}\nWaktu: ${formatTime(pickup.pickupStart)}–${formatTime(pickup.pickupEnd)} WIB\nLokasi: ${pickup.pickupLocation}${pickup.pickupFloor ? `, ${pickup.pickupFloor}` : ""}\n\nBalas /confirm untuk menerapkan atau /cancel untuk membatalkan.`
    );
  }
}

async function applyOwnerAction(
  phone: string,
  context: Record<string, unknown>,
  clear: () => Promise<void>
) {
  const store = getStore();
  const action = String(context.action ?? "");
  const payload = (context.payload ?? {}) as Record<string, unknown>;
  try {
    if (action === "price") {
      const product = await store.getProduct();
      await store.updateProduct(
        {
          name: product.name,
          description: product.description,
          price: Number(payload.price),
          imageUrl: product.imageUrl,
          isActive: product.isActive,
        },
        ownerActor
      );
      await clear();
      await reply(phone, `Harga produk berhasil diubah menjadi ${formatRupiah(Number(payload.price))}. Pesanan lama tidak terpengaruh.`);
      return;
    }

    if (action === "quota") {
      const session = await store.getActiveSession();
      if (!session) throw new Error("Sesi aktif tidak ditemukan.");
      await store.updateSession(
        session.id,
        {
          sessionDate: session.sessionDate,
          maxQuantity: Number(payload.maxQuantity),
          pickupStart: session.pickupStart,
          pickupEnd: session.pickupEnd,
          pickupLocation: session.pickupLocation,
          pickupFloor: session.pickupFloor,
          pickupNotes: session.pickupNotes,
          minQuantity: session.minQuantity,
          autoCloseOnFull: session.autoCloseOnFull,
          isOpen: !session.manualClosed,
        },
        ownerActor
      );
      await clear();
      await reply(phone, `Kuota berhasil diubah menjadi ${payload.maxQuantity} bungkus.`);
      return;
    }

    if (action === "close" || action === "open") {
      const session = await store.getActiveSession();
      if (!session) throw new Error("Sesi aktif tidak ditemukan.");
      const open = action === "open";
      await store.setSessionOpen(session.id, open, open ? null : "MANUAL", ownerActor);
      await clear();
      await reply(phone, `Pesanan berhasil ${open ? "dibuka" : "ditutup"}. Website customer sudah mengikuti perubahan ini.`);
      return;
    }

    if (action === "pickup") {
      const session = await store.getActiveSession();
      if (!session) throw new Error("Sesi aktif tidak ditemukan.");
      const pickup = payload.pickup as Record<string, string>;
      await store.updateSession(
        session.id,
        {
          sessionDate: pickup.sessionDate,
          maxQuantity: session.maxQuantity,
          pickupStart: pickup.pickupStart,
          pickupEnd: pickup.pickupEnd,
          pickupLocation: pickup.pickupLocation,
          pickupFloor: pickup.pickupFloor,
          pickupNotes: pickup.pickupNotes ?? session.pickupNotes,
          minQuantity: session.minQuantity,
          autoCloseOnFull: session.autoCloseOnFull,
          isOpen: !session.manualClosed,
        },
        ownerActor
      );
      await clear();
      await reply(
        phone,
        `Jadwal pickup berhasil diperbarui.\n\n${pickupLabel(pickup.sessionDate)}\n${formatTime(pickup.pickupStart)}–${formatTime(pickup.pickupEnd)} WIB\n${pickup.pickupLocation}${pickup.pickupFloor ? `, ${pickup.pickupFloor}` : ""}`
      );
      return;
    }

    await clear();
    await reply(phone, "Aksi tidak dikenali dan dibatalkan.");
  } catch (error) {
    await clear();
    await reply(phone, `Gagal menerapkan perubahan: ${error instanceof Error ? error.message : "kesalahan tidak diketahui"}`);
  }
}

async function handleCustomerAction(phone: string, payloadId: string) {
  const store = getStore();
  const [action, orderId] = payloadId.split(":");
  const order = orderId ? await store.getOrderById(orderId) : null;
  if (!order || normalizeWhatsApp(order.whatsappNumber) !== normalizeWhatsApp(phone)) {
    await reply(phone, "Pesanan tidak ditemukan untuk nomor WhatsApp ini.");
    return;
  }

  if (action === "customer_upload") {
    if (order.paymentStatus === "PAID" || order.orderStatus === "CANCELLED") {
      await reply(phone, "Pesanan ini sudah lunas atau dibatalkan.");
      return;
    }
    await store.setWhatsAppSession(phone, "CUSTOMER_IMAGE", { orderId: order.id });
    await reply(
      phone,
      `Silakan kirim foto bukti pembayaran untuk pesanan #${order.orderNumber}.\n\nTotal: ${formatRupiah(order.totalPrice)}\n\nKirim sebagai FOTO (bukan dokumen). /cancel untuk membatalkan.`
    );
    return;
  }

  if (action === "customer_cancel") {
    await store.setWhatsAppSession(phone, "CUSTOMER_CANCEL_CONFIRM", { orderId: order.id });
    await reply(
      phone,
      `Yakin ingin membatalkan pesanan #${order.orderNumber}?\n\nTotal: ${formatRupiah(order.totalPrice)}\nKuota akan dikembalikan otomatis setelah pembatalan.\n\nPilih tindakan:`,
      [
        { id: `customer_confirm_cancel:${order.id}`, title: "Ya, Batalkan" },
        { id: `customer_keep:${order.id}`, title: "Tidak Jadi" },
      ]
    );
    return;
  }

  if (action === "customer_confirm_cancel") {
    await cancelOrder(order.id, { id: null, label: `Customer (${phone})` }, "Dibatalkan oleh customer melalui WhatsApp", {
      byOwner: false,
    });
    await store.setWhatsAppSession(phone, "IDLE", {});
    await reply(phone, `Pesanan #${order.orderNumber} sudah dibatalkan dan kuota telah dikembalikan. Terima kasih.`);
    return;
  }

  if (action === "customer_keep") {
    await store.setWhatsAppSession(phone, "IDLE", {});
    await reply(phone, `Pesanan #${order.orderNumber} tetap aktif. Silakan selesaikan pembayaran sebelum batas waktu reservasi.`);
    return;
  }

  if (action === "customer_track") {
    await reply(
      phone,
      `Status pesanan #${order.orderNumber}\n\nPembayaran: ${PAYMENT_STATUS_LABELS[order.paymentStatus]}\nPesanan: ${ORDER_STATUS_LABELS[order.orderStatus]}\nTotal: ${formatRupiah(order.totalPrice)}\n\nLink tracking:\n${trackingUrl(order)}`
    );
    return;
  }

  await reply(phone, "Aksi tidak dikenali.");
}

async function handleInboundImage(phone: string, message: WhatsAppMessage, owner: boolean) {
  const store = getStore();
  const state = await store.getWhatsAppSession(phone);
  const mediaId = message.image?.id;
  if (!mediaId) {
    await reply(phone, "Gambar tidak dapat dibaca. Silakan kirim ulang sebagai foto.");
    return;
  }

  await reply(phone, "Gambar diterima, sedang diproses...");

  try {
    const { buffer, mime } = await downloadWhatsAppMedia(mediaId);

    if (owner && state?.state === "OWNER_QRIS") {
      const stored = await downloadAndStoreImage(buffer, mime, "qris");
      const config = await store.getPaymentConfig();
      await store.updatePaymentConfig(
        { qrisImageUrl: stored.url, paymentInstructions: config.paymentInstructions },
        ownerActor
      );
      await store.setWhatsAppSession(phone, "IDLE", {});
      await reply(
        phone,
        `QRIS berhasil diperbarui.\n\nGambar: ${stored.url.startsWith("http") ? stored.url : `${getAppUrl()}${stored.url}`}\n\nPesanan baru akan memakai QRIS ini. Pesanan lama tetap memakai snapshot QRIS sebelumnya.`
      );
      return;
    }

    if (!owner) {
      let orderId = state?.state === "CUSTOMER_IMAGE" ? String(state.context.orderId ?? "") : "";
      if (!orderId) {
        const latest = await store.findLatestOrderByPhone(normalizeWhatsApp(phone));
        if (latest && latest.paymentStatus !== "PAID" && latest.orderStatus !== "CANCELLED") orderId = latest.id;
      }
      if (!orderId) {
        await reply(phone, "Tidak ada pesanan aktif untuk nomor ini. Buat pesanan terlebih dahulu di website GEPRRREK.");
        return;
      }
      const order = await store.getOrderById(orderId);
      if (!order || normalizeWhatsApp(order.whatsappNumber) !== normalizeWhatsApp(phone)) {
        await reply(phone, "Pesanan tidak ditemukan untuk nomor WhatsApp ini.");
        return;
      }
      if (order.paymentStatus === "PAID") {
        await reply(phone, "Pesanan ini sudah lunas.");
        return;
      }
      const stored = await downloadAndStoreImage(buffer, mime, `proofs/${order.orderNumber}`);
      await attachPaymentProof(order, stored.url);
      await store.setWhatsAppSession(phone, "IDLE", {});
      await reply(
        phone,
        `Bukti pembayaran untuk pesanan #${order.orderNumber} sudah diterima.\n\nStatus: PROOF SUBMITTED\nMohon tunggu verifikasi admin GEPRRREK.`
      );
      return;
    }

    await reply(phone, "Gambar diterima, tetapi tidak ada proses yang membutuhkan gambar. Gunakan /qris untuk mengganti QRIS.");
  } catch (error) {
    await reply(phone, `Gagal memproses gambar: ${error instanceof Error ? error.message : "kesalahan tidak diketahui"}`);
  }
}

async function handleInbound(phone: string, message: WhatsAppMessage) {
  const store = getStore();
  const owners = await getOwnerNumbers();
  const owner = isOwnerPhone(phone, owners);
  const state = await store.getWhatsAppSession(phone);

  if (message.type === "image") {
    await handleInboundImage(phone, message, owner);
    return;
  }

  if (message.type === "interactive" || message.type === "button") {
    const payloadId = message.interactive?.button_reply?.id ?? message.button?.payload ?? "";
    if (!payloadId) {
      await reply(phone, "Tombol tidak dikenali.");
      return;
    }
    if (payloadId.startsWith("confirm_payment:")) {
      if (!owner) {
        await reply(phone, "Hanya owner GEPRRREK yang dapat mengonfirmasi pembayaran.");
        return;
      }
      const orderId = payloadId.split(":")[1];
      const order = await store.getOrderById(orderId);
      if (!order) {
        await reply(phone, "Pesanan tidak ditemukan.");
        return;
      }
      try {
        await approveOrderPayment(orderId, ownerActor);
        await reply(phone, `Pembayaran #${order.orderNumber} dikonfirmasi. Customer sudah menerima notifikasi.`);
      } catch (error) {
        await reply(phone, `Gagal mengonfirmasi: ${error instanceof Error ? error.message : "kesalahan tidak diketahui"}`);
      }
      return;
    }
    if (payloadId.startsWith("reject_payment:")) {
      if (!owner) {
        await reply(phone, "Hanya owner GEPRRREK yang dapat menolak pembayaran.");
        return;
      }
      const orderId = payloadId.split(":")[1];
      await store.setWhatsAppSession(phone, "OWNER_REJECT_REASON", { orderId });
      await reply(phone, "Kirim alasan penolakan pembayaran (minimal 3 karakter), atau /cancel untuk membatalkan.");
      return;
    }
    await handleCustomerAction(phone, payloadId);
    return;
  }

  const text = (message.text?.body ?? "").trim();
  if (!text) {
    await reply(phone, "Pesan tidak dikenali.");
    return;
  }

  if (owner) {
    await handleOwner(phone, text);
    return;
  }

  const lower = text.toLowerCase();
  if (state?.state === "CUSTOMER_CANCEL_CONFIRM" && ["/confirm", "ya", "confirm"].includes(lower)) {
    await handleCustomerAction(phone, `customer_confirm_cancel:${state.context.orderId}`);
    return;
  }
  if (state?.state === "CUSTOMER_IMAGE") {
    await reply(phone, "Kirim bukti pembayaran sebagai FOTO, atau /cancel untuk membatalkan.");
    return;
  }
  if (lower === "/cancel" || lower === "batal") {
    await store.setWhatsAppSession(phone, "IDLE", {});
    await reply(phone, "Baik, proses dibatalkan. Ketik apa saja untuk melihat bantuan.");
    return;
  }
  if (lower === "/status" || lower === "status") {
    const latest = await store.findLatestOrderByPhone(normalizeWhatsApp(phone));
    if (latest) {
      await reply(
        phone,
        `Pesanan terakhir: #${latest.orderNumber}\n\nPembayaran: ${PAYMENT_STATUS_LABELS[latest.paymentStatus]}\nPesanan: ${ORDER_STATUS_LABELS[latest.orderStatus]}\nTotal: ${formatRupiah(latest.totalPrice)}\n\nTracking: ${trackingUrl(latest)}`
      );
    } else {
      await reply(phone, `Belum ada pesanan untuk nomor ini. Pesan sekarang di ${getAppUrl()}`);
    }
    return;
  }

  await reply(
    phone,
    `Halo! Ini WhatsApp Bot GEPRRREK.\n\nKetik /status untuk melihat pesanan terakhir, atau kunjungi ${getAppUrl()} untuk memesan.\n\nBantuan customer: hubungi owner GEPRRREK melalui website.`
  );
}

/**
 * Development / QA helper: feeds an inbound text through the exact same bot
 * pipeline without Meta. Used by the admin WhatsApp simulator. It is not
 * reachable from the public webhook and never bypasses owner checks.
 */
export async function simulateWhatsAppInbound(phoneInput: string, text: string): Promise<void> {
  const phone = normalizeWhatsApp(phoneInput);
  const store = getStore();
  const message: WhatsAppMessage = {
    id: `sim_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    from: phone,
    type: "text",
    text: { body: text },
  };
  await store.recordWhatsAppMessage({
    phoneNumber: phone,
    messageType: "text",
    direction: "INBOUND",
    messageId: message.id,
    deliveryStatus: "simulated",
    body: text,
  });
  await handleInbound(phone, message);
}

export async function processWhatsAppWebhook(payload: WhatsAppPayload): Promise<void> {
  const store = getStore();
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value) continue;

      for (const status of value.statuses ?? []) {
        const eventId = `wa_status_${status.id}_${status.status}_${status.timestamp}`;
        const isNew = await store.markWebhookEvent(eventId).catch(() => false);
        if (!isNew) continue;
        await store.updateWhatsAppDelivery(status.id, status.status);
      }

      for (const message of value.messages ?? []) {
        const isNew = await store.markWebhookEvent(`wa_msg_${message.id}`).catch(() => false);
        if (!isNew) continue;
        const phone = normalizeWhatsApp(message.from);
        const body =
          message.text?.body ??
          message.interactive?.button_reply?.title ??
          message.button?.text ??
          message.image?.caption ??
          `[${message.type}]`;

        await store
          .recordWhatsAppMessage({
            phoneNumber: phone,
            messageType: message.type,
            direction: "INBOUND",
            messageId: message.id,
            deliveryStatus: "received",
            body,
          })
          .catch(() => undefined);

        if (isWhatsAppConfigured()) await markWhatsAppRead(message.id);
        await handleInbound(phone, message);
      }
    }
  }
}
