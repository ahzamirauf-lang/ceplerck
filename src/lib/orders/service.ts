import { getStore } from "@/lib/store";
import { todayInJakarta } from "@/lib/format";
import type { Actor, CreateOrderResult } from "@/lib/store/types";
import type { CreateOrderInput, OrderWithDetails } from "@/types";
import {
  notifyCancelled,
  notifyOrderCreated,
  notifyPaymentConfirmed,
  notifyPaymentFollowup,
  notifyPaymentRejected,
  notifyPickupReminder,
  notifyProofSubmitted,
  notifyStatusUpdate,
} from "@/lib/whatsapp/notifications";

export async function placeOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
  const store = getStore();
  const result = await store.createOrder(input);
  if (!result.reused) {
    await notifyOrderCreated(result.order, result.session);
  }
  return result;
}

export async function attachPaymentProof(order: OrderWithDetails, fileUrl: string): Promise<OrderWithDetails> {
  const store = getStore();
  await store.addPaymentProof(order.id, fileUrl);
  const updated = await store.getOrderById(order.id);
  if (updated) await notifyProofSubmitted(updated);
  return updated ?? order;
}

export async function approveOrderPayment(orderId: string, actor: Actor): Promise<OrderWithDetails> {
  const store = getStore();
  const wasPaid = (await store.getOrderById(orderId))?.paymentStatus === "PAID";
  let updated = await store.approvePayment(orderId, actor);
  if (wasPaid) return updated;

  // Confirmed orders go straight to the kitchen, so the customer gets one message.
  if (updated.orderStatus === "PAYMENT_CONFIRMED") {
    try {
      updated = await store.updateOrderStatus(orderId, "PREPARING", actor);
    } catch (error) {
      console.error("[orders] auto PREPARING gagal:", error instanceof Error ? error.message : error);
    }
  }
  await notifyPaymentConfirmed(updated, updated.session);
  return updated;
}

export async function rejectOrderPayment(
  orderId: string,
  actor: Actor,
  reason: string
): Promise<OrderWithDetails> {
  const store = getStore();
  const updated = await store.rejectPayment(orderId, actor, reason);
  await notifyPaymentRejected(updated, reason);
  return updated;
}

export async function cancelOrder(
  orderId: string,
  actor: Actor,
  reason: string,
  options: { byOwner: boolean }
): Promise<OrderWithDetails> {
  const store = getStore();
  const updated = await store.cancelOrder(orderId, actor, reason);
  await notifyCancelled(updated, updated.session, options.byOwner);
  return updated;
}

export async function advanceOrderStatus(
  orderId: string,
  status: "PREPARING" | "READY_FOR_PICKUP" | "COMPLETED" | "PAYMENT_CONFIRMED",
  actor: Actor
): Promise<OrderWithDetails> {
  const store = getStore();
  const updated = await store.updateOrderStatus(orderId, status, actor);
  await notifyStatusUpdate(updated, status);
  return updated;
}

export async function runExpiryAndFollowups(): Promise<{ expired: number; followups: number }> {
  const store = getStore();
  const expired = await store.expireReservations();
  const candidates = await store.getOrdersForFollowup();
  let followups = 0;
  for (const order of candidates) {
    await notifyPaymentFollowup(order);
    await store.markFollowup(order.id);
    followups += 1;
  }
  return { expired, followups };
}

export async function runPickupReminders(): Promise<{ reminders: number; sessionDate: string }> {
  const store = getStore();
  const sessionDate = todayInJakarta();
  const orders = await store.getOrdersForPickupReminder(sessionDate);
  let reminders = 0;
  for (const order of orders) {
    await notifyPickupReminder(order);
    reminders += 1;
  }
  return { reminders, sessionDate };
}
