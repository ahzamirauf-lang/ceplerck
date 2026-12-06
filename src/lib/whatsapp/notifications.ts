import { formatRupiah, formatTime, normalizeWhatsApp, pickupLabel } from "@/lib/format";
import { getAppUrl, getWhatsAppConfig, getWhatsAppTransport } from "@/lib/env";
import type { Order, OrderSession, OrderStatus, OrderWithDetails } from "@/types";
import { ORDER_STATUS_LABELS } from "@/types";
import { getStore } from "@/lib/store";
import { sendWhatsAppButtons, sendWhatsAppImage, sendWhatsAppText } from "@/lib/whatsapp/client";

export function trackingUrl(order: Pick<Order, "orderNumber" | "trackingToken">): string {
  return `${getAppUrl()}/tracking/${encodeURIComponent(order.orderNumber)}?token=${encodeURIComponent(order.trackingToken)}`;
}

function pickupBlock(session: OrderSession | null): string {
  if (!session) return "-";
  return [
    pickupLabel(session.sessionDate),
    `${formatTime(session.pickupStart)}–${formatTime(session.pickupEnd)} WIB`,
    `${session.pickupLocation}${session.pickupFloor ? `, ${session.pickupFloor}` : ""}`,
  ].join("\n");
}

export async function getOwnerNumbers(): Promise<string[]> {
  const settings = await getStore().getSettings();
  const fromSettings = settings.ownerWhatsappNumbers
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const fromEnv = getWhatsAppConfig().ownerNumbers;
  return [...new Set([...fromEnv, ...fromSettings].map(normalizeWhatsApp).filter(Boolean))];
}

export function isOwnerPhone(phone: string, ownerNumbers: string[]): boolean {
  const normalized = normalizeWhatsApp(phone);
  return ownerNumbers.some((owner) => normalizeWhatsApp(owner) === normalized);
}

async function safe(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (error) {
    console.error("[whatsapp] notification failed", error);
  }
}

export async function notifyOrderCreated(order: Order, session: OrderSession) {
  await safe(() =>
    sendWhatsAppText(
      order.whatsappNumber,
      `Halo, ${order.customerName}!\n\nTerima kasih sudah memesan di GEPRRREK!\n\nBerikut detail pesanan kamu:\n\nOrder ID: #${order.orderNumber}\nNama: ${order.customerName}\nJurusan: ${order.major}\nJumlah: ${order.quantity} bungkus\nTotal: ${formatRupiah(order.totalPrice)}\nStatus pembayaran: Menunggu pembayaran.\n\nPengambilan:\n${pickupBlock(session)}\n\nSilakan selesaikan pembayaran menggunakan QRIS yang tersedia di website.\n\nCek status pesanan: ${trackingUrl(order)}\n\nTerima kasih!`,
      { messageType: "order_created", orderId: order.id }
    )
  );

  const owners = await getOwnerNumbers();
  await safe(() =>
    Promise.all(
      owners.map((owner) =>
        sendWhatsAppText(
          owner,
          `GEPRRREK — PESANAN BARU\n\nOrder #${order.orderNumber}\nCustomer: ${order.customerName} (${order.major})\nJumlah: ${order.quantity} bungkus\nTotal: ${formatRupiah(order.totalPrice)}\n\nSisa pembayaran belum diterima. Pantau di dashboard: ${getAppUrl()}/admin/orders`,
          { messageType: "owner_new_order", orderId: order.id }
        )
      )
    )
  );
}

export async function notifyProofSubmitted(order: OrderWithDetails) {
  const proof = order.proofs[0];
  const owners = await getOwnerNumbers();
  const proofUrl = proof
    ? proof.fileUrl.startsWith("http")
      ? proof.fileUrl
      : `${getAppUrl()}${proof.fileUrl}`
    : null;
  const proofText = proofUrl ? `\n\nBukti pembayaran: ${proofUrl}` : "";
  const canSendImage = Boolean(
    proofUrl && (proof?.fileUrl.startsWith("http") || getWhatsAppTransport() === "baileys")
  );

  await safe(() =>
    sendWhatsAppText(
      order.whatsappNumber,
      `Terima kasih, ${order.customerName}!\n\nBukti pembayaran untuk pesanan #${order.orderNumber} sudah kami terima.\n\nStatus: PROOF SUBMITTED\nTotal: ${formatRupiah(order.totalPrice)}\n\nMohon tunggu verifikasi dari admin GEPRRREK. Kami akan mengabari lewat WhatsApp setelah pembayaran diperiksa.`,
      { messageType: "proof_received", orderId: order.id }
    )
  );

  await safe(() =>
    Promise.all(
      owners.map(async (owner) => {
        if (proofUrl && canSendImage) {
          await sendWhatsAppImage(
            owner,
            proofUrl,
            `GEPRRREK — PAYMENT VERIFICATION\n\nOrder #${order.orderNumber}\nCustomer: ${order.customerName}\nJurusan: ${order.major}\nQuantity: ${order.quantity} packages\nTotal: ${formatRupiah(order.totalPrice)}\n\nPayment proof has been submitted.`,
            { messageType: "owner_payment_proof", orderId: order.id }
          );
        }
        await sendWhatsAppButtons(
          owner,
          `GEPRRREK — PAYMENT VERIFICATION\n\nOrder #${order.orderNumber}\nCustomer: ${order.customerName}\nJurusan: ${order.major}\nQuantity: ${order.quantity} packages\nTotal: ${formatRupiah(order.totalPrice)}\n\nPayment proof has been submitted.${proofText}`,
          [
            { id: `confirm_payment:${order.id}`, title: "✅ Konfirmasi" },
            { id: `reject_payment:${order.id}`, title: "❌ Tolak" },
          ],
          { messageType: "owner_payment_actions", orderId: order.id, footer: "GEPRRREK Owner" }
        );
      })
    )
  );
}

export async function notifyPaymentConfirmed(order: Order, session: OrderSession | null) {
  await safe(() =>
    sendWhatsAppText(
      order.whatsappNumber,
      `Pesanan kamu sudah dikonfirmasi!\n\nPesanan: #${order.orderNumber}\nJumlah: ${order.quantity} bungkus\nTotal: ${formatRupiah(order.totalPrice)}\nStatus: ${order.orderStatus === "PREPARING" ? "Sedang di dapur" : "Pembayaran dikonfirmasi"}.\n\nPesanan kamu sedang diproses di dapur GEPRRREK.\n\nJangan lupa ambil pesanan sesuai jadwal berikut:\n\nTanggal: ${session ? pickupLabel(session.sessionDate) : "-"}\nWaktu: ${session ? `${formatTime(session.pickupStart)}–${formatTime(session.pickupEnd)} WIB` : "-"}\nLokasi: ${session ? `${session.pickupLocation}${session.pickupFloor ? `, ${session.pickupFloor}` : ""}` : "-"}\n\nTerima kasih sudah memesan di GEPRRREK!\n\nLihat status: ${trackingUrl(order)}`,
      { messageType: "payment_confirmed", orderId: order.id }
    )
  );
}

export async function notifyPaymentRejected(order: Order, reason: string) {
  await safe(() =>
    sendWhatsAppButtons(
      order.whatsappNumber,
      `Halo ${order.customerName}!\n\nPembayaran untuk pesanan #${order.orderNumber} belum berhasil diverifikasi.\n\nAlasan: ${reason}\n\nSilakan pilih tindakan berikut:`,
      [
        { id: `customer_upload:${order.id}`, title: "Upload Ulang" },
        { id: `customer_cancel:${order.id}`, title: "Batalkan" },
      ],
      { messageType: "payment_rejected", orderId: order.id }
    )
  );
}

export async function notifyCancelled(order: Order, session: OrderSession | null, byOwner: boolean) {
  await safe(() =>
    sendWhatsAppText(
      order.whatsappNumber,
      `Halo ${order.customerName},\n\nPesanan #${order.orderNumber} telah dibatalkan.\n\nTotal: ${formatRupiah(order.totalPrice)}\nAlasan: ${order.cancellationReason ?? "Dibatalkan"}\n\n${byOwner ? "Silakan hubungi owner GEPRRREK jika kamu membutuhkan bantuan atau refund." : "Kuota pesanan sudah dikembalikan. Kamu dapat membuat pesanan baru selama kuota masih tersedia."}\n\nTerima kasih.`,
      { messageType: "order_cancelled", orderId: order.id }
    )
  );

  if (!byOwner) {
    const owners = await getOwnerNumbers();
    await safe(() =>
      Promise.all(
        owners.map((owner) =>
          sendWhatsAppText(
            owner,
            `GEPRRREK — PESANAN DIBATALKAN\n\nOrder #${order.orderNumber}\nCustomer: ${order.customerName}\nJumlah: ${order.quantity} bungkus\nTotal: ${formatRupiah(order.totalPrice)}\nAlasan: ${order.cancellationReason ?? "-"}\n\nKuota sudah dirilis otomatis. Jadwal pickup: ${session ? pickupLabel(session.sessionDate) : "-"}.`,
            { messageType: "owner_order_cancelled", orderId: order.id }
          )
        )
      )
    );
  }
}

export async function notifyStatusUpdate(order: Order, status: OrderStatus) {
  const messages: Partial<Record<OrderStatus, string>> = {
    PREPARING: `Pesanan #${order.orderNumber} sedang disiapkan oleh dapur GEPRRREK.`,
    READY_FOR_PICKUP: `Pesanan #${order.orderNumber} sudah SIAP DIAMBIL! Tunjukkan nomor pesanan kepada tim GEPRRREK.`,
    COMPLETED: `Pesanan #${order.orderNumber} sudah selesai. Terima kasih sudah memesan di GEPRRREK!`,
  };
  const body = messages[status];
  if (!body) return;
  await safe(() =>
    sendWhatsAppText(
      order.whatsappNumber,
      `Halo ${order.customerName}!\n\n${body}\n\nStatus: ${ORDER_STATUS_LABELS[status]}\n\nDetail: ${trackingUrl(order)}`,
      { messageType: `status_${status.toLowerCase()}`, orderId: order.id }
    )
  );
}

export async function notifyPaymentFollowup(order: Order) {
  await safe(() =>
    sendWhatsAppButtons(
      order.whatsappNumber,
      `Halo ${order.customerName}!\n\nPembayaran pesanan kamu belum kami terima atau belum berhasil diverifikasi.\n\nPesanan: #${order.orderNumber}\nTotal: ${formatRupiah(order.totalPrice)}\n\nSilakan pilih tindakan berikut:`,
      [
        { id: `customer_upload:${order.id}`, title: "Kirim Bukti" },
        { id: `customer_cancel:${order.id}`, title: "Batalkan" },
        { id: `customer_track:${order.id}`, title: "Cek Status" },
      ],
      { messageType: "payment_followup", orderId: order.id }
    )
  );
}
