import { formatRupiah, formatTime, normalizeWhatsApp, pickupLabel } from "@/lib/format";
import { getAppUrl, getWhatsAppConfig, getWhatsAppTransport } from "@/lib/env";
import type { Order, OrderSession, OrderStatus, OrderWithDetails } from "@/types";
import { ORDER_STATUS_LABELS } from "@/types";
import { getStore } from "@/lib/store";
import { sendWhatsAppButtons, sendWhatsAppImage, sendWhatsAppText } from "@/lib/whatsapp/client";
import { DEFAULT_MESSAGES, renderMessage, type MessageKey } from "@/lib/whatsapp/templates";

export function trackingUrl(order: Pick<Order, "orderNumber" | "trackingToken">): string {
  return `${getAppUrl()}/tracking/${encodeURIComponent(order.orderNumber)}?token=${encodeURIComponent(order.trackingToken)}`;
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

async function buildMsg(
  key: MessageKey,
  order: Order,
  session: OrderSession | null,
  extra: Record<string, string> = {}
): Promise<{ enabled: boolean; text: string }> {
  const cfg = await getStore().getMessageConfig().catch(() => null);
  const template = cfg?.templates[key] ?? DEFAULT_MESSAGES[key];
  const enabled = cfg ? cfg.enabled[key] : true;
  const text = renderMessage(template, {
    nama: order.customerName,
    order: order.orderNumber,
    jurusan: order.major,
    jumlah: String(order.quantity),
    total: formatRupiah(order.totalPrice),
    status: ORDER_STATUS_LABELS[order.orderStatus],
    tanggal: session ? pickupLabel(session.sessionDate) : "-",
    waktu: session ? `${formatTime(session.pickupStart)}–${formatTime(session.pickupEnd)} WIB` : "-",
    lokasi: session ? `${session.pickupLocation}${session.pickupFloor ? `, ${session.pickupFloor}` : ""}` : "-",
    link: trackingUrl(order),
    alasan: extra.alasan ?? "-",
    catatan: extra.catatan ?? "-",
  });
  return { enabled, text };
}

export async function notifyOrderCreated(order: Order, session: OrderSession) {
  await safe(async () => {
    const m = await buildMsg("order_created", order, session);
    if (!m.enabled) return;
    await sendWhatsAppText(order.whatsappNumber, m.text, {
      messageType: "order_created",
      orderId: order.id,
    });
  });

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

  await safe(async () => {
    const m = await buildMsg("proof_received", order, order.session);
    if (!m.enabled) return;
    await sendWhatsAppText(order.whatsappNumber, m.text, {
      messageType: "proof_received",
      orderId: order.id,
    });
  });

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
  await safe(async () => {
    const m = await buildMsg("payment_confirmed", order, session);
    if (!m.enabled) return;
    await sendWhatsAppText(order.whatsappNumber, m.text, {
      messageType: "payment_confirmed",
      orderId: order.id,
    });
  });
}

export async function notifyPaymentRejected(order: Order, reason: string) {
  await safe(async () => {
    const m = await buildMsg("payment_rejected", order, null, { alasan: reason });
    if (!m.enabled) return;
    await sendWhatsAppButtons(
      order.whatsappNumber,
      m.text,
      [
        { id: `customer_upload:${order.id}`, title: "Upload Ulang" },
        { id: `customer_cancel:${order.id}`, title: "Batalkan" },
      ],
      { messageType: "payment_rejected", orderId: order.id }
    );
  });
}

export async function notifyCancelled(order: Order, session: OrderSession | null, byOwner: boolean) {
  const catatan = byOwner
    ? "Silakan hubungi owner GEPRRREK jika kamu membutuhkan bantuan atau refund."
    : "Kuota pesanan sudah dikembalikan. Kamu dapat membuat pesanan baru selama kuota masih tersedia.";
  await safe(async () => {
    const m = await buildMsg("order_cancelled", order, session, {
      alasan: order.cancellationReason ?? "Dibatalkan",
      catatan,
    });
    if (!m.enabled) return;
    await sendWhatsAppText(order.whatsappNumber, m.text, {
      messageType: "order_cancelled",
      orderId: order.id,
    });
  });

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

const STATUS_TEMPLATE: Partial<Record<OrderStatus, MessageKey>> = {
  PREPARING: "status_preparing",
  READY_FOR_PICKUP: "status_ready",
  COMPLETED: "status_completed",
};

export async function notifyStatusUpdate(order: Order, status: OrderStatus) {
  const key = STATUS_TEMPLATE[status];
  if (!key) return;
  const session = "session" in order ? (order as OrderWithDetails).session : null;
  await safe(async () => {
    const m = await buildMsg(key, order, session);
    if (!m.enabled) return;
    await sendWhatsAppText(order.whatsappNumber, m.text, {
      messageType: `status_${status.toLowerCase()}`,
      orderId: order.id,
    });
  });
}

export async function notifyPickupReminder(order: OrderWithDetails) {
  await safe(async () => {
    const m = await buildMsg("pickup_reminder", order, order.session);
    if (!m.enabled) return;
    await sendWhatsAppText(order.whatsappNumber, m.text, {
      messageType: "pickup_reminder",
      orderId: order.id,
    });
  });
}

export async function notifyPaymentFollowup(order: Order) {
  await safe(async () => {
    const m = await buildMsg("payment_followup", order, null);
    if (!m.enabled) return;
    await sendWhatsAppButtons(
      order.whatsappNumber,
      m.text,
      [
        { id: `customer_upload:${order.id}`, title: "Kirim Bukti" },
        { id: `customer_cancel:${order.id}`, title: "Batalkan" },
        { id: `customer_track:${order.id}`, title: "Cek Status" },
      ],
      { messageType: "payment_followup", orderId: order.id }
    );
  });
}
