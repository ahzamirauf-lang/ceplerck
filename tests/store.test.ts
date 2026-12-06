import { beforeAll, describe, expect, it } from "vitest";
import type { DataStore } from "@/lib/store/types";
import type { Actor } from "@/lib/store/types";
import { tomorrowInJakarta } from "@/lib/format";

const actor: Actor = { id: "test-admin", label: "Test Admin" };

let store: DataStore;

async function useFreshSession(maxQuantity = 10) {
  const session = await store.createSession(
    {
      sessionDate: tomorrowInJakarta(),
      maxQuantity,
      pickupStart: "10:00",
      pickupEnd: "10:30",
      pickupLocation: "BINUS University Bandung",
      pickupFloor: "Lantai 5",
      pickupNotes: "",
      minQuantity: 1,
      autoCloseOnFull: true,
      isOpen: true,
    },
    actor
  );
  await store.setActiveSession(session.id, actor);
  return session;
}

beforeAll(async () => {
  const { getStore } = await import("@/lib/store");
  store = getStore();
  await store.updatePaymentConfig(
    {
      qrisImageUrl: "/uploads/test-qris.png",
      paymentInstructions: "Scan QRIS lalu unggah bukti.",
    },
    actor
  );
  await store.updateProduct(
    {
      name: "Ayam Geprek + Nasi",
      description: "Ayam geprek untuk pengujian otomatis.",
      price: 17000,
      imageUrl: "/brand/product-placeholder.svg",
      isActive: true,
    },
    actor
  );
});

describe("order lifecycle and snapshots", () => {
  it("creates an order with immutable price, QRIS, and instructions snapshots", async () => {
    const result = await store.createOrder({
      customerName: "Ayu Test",
      major: "Sistem Informasi",
      whatsappNumber: "628111111111",
      quantity: 2,
      notes: "Pedas sedang",
      idempotencyKey: "idem-order-00000001",
    });

    expect(result.reused).toBe(false);
    expect(result.order.unitPriceSnapshot).toBe(17000);
    expect(result.order.totalPrice).toBe(34000);
    expect(result.order.qrisImageUrlSnapshot).toBe("/uploads/test-qris.png");
    expect(result.order.paymentInstructionsSnapshot).toContain("Scan QRIS");
    expect(result.order.orderStatus).toBe("AWAITING_PAYMENT");
    expect(result.order.paymentStatus).toBe("UNPAID");

    await store.updateProduct(
      {
        name: "Ayam Geprek + Nasi",
        description: "Ayam geprek untuk pengujian otomatis.",
        price: 21000,
        imageUrl: "/brand/product-placeholder.svg",
        isActive: true,
      },
      actor
    );

    const reloaded = await store.getOrderById(result.order.id);
    expect(reloaded?.unitPriceSnapshot).toBe(17000);
    expect(reloaded?.totalPrice).toBe(34000);
  });

  it("returns the same order for a repeated idempotency key", async () => {
    const input = {
      customerName: "Budi Test",
      major: "Teknik Informatika",
      whatsappNumber: "628122222222",
      quantity: 1,
      notes: "",
      idempotencyKey: "idem-order-00000002",
    };
    const first = await store.createOrder(input);
    const second = await store.createOrder(input);
    expect(second.reused).toBe(true);
    expect(second.order.id).toBe(first.order.id);
    expect(second.order.orderNumber).toBe(first.order.orderNumber);
  });

  it("reserves quota atomically and rejects orders beyond the remaining capacity", async () => {
    const overview = await store.getPublicOverview();
    const remaining = overview.stats.remaining;
    expect(remaining).toBeGreaterThan(0);

    await expect(
      store.createOrder({
        customerName: "Terlalu Banyak",
        major: "Manajemen",
        whatsappNumber: "628133333333",
        quantity: remaining + 1,
        notes: "",
        idempotencyKey: "idem-order-over-quota",
      })
    ).rejects.toThrow(/kuota/i);

    const fill = await store.createOrder({
      customerName: "Isi Penuh",
      major: "Akuntansi",
      whatsappNumber: "628144444444",
      quantity: remaining,
      notes: "",
      idempotencyKey: "idem-order-fill-quota",
    });
    expect(fill.order.quantity).toBe(remaining);

    const after = await store.getPublicOverview();
    expect(after.stats.remaining).toBe(0);
    expect(after.stats.isOpen).toBe(false);

    await expect(
      store.createOrder({
        customerName: "Terlambat",
        major: "Desain",
        whatsappNumber: "628155555555",
        quantity: 1,
        notes: "",
        idempotencyKey: "idem-order-after-full",
      })
    ).rejects.toThrow(/penuh|kuota/i);
  });

  it("moves a proof through review to paid and blocks rejection after payment", async () => {
    await useFreshSession(5);
    const order = await store.createOrder({
      customerName: "Citra Test",
      major: "Psikologi",
      whatsappNumber: "628166666666",
      quantity: 1,
      notes: "",
      idempotencyKey: "idem-order-00000003",
    });

    const proof = await store.addPaymentProof(order.order.id, "/uploads/proof-test.png");
    expect(proof.verificationStatus).toBe("PENDING");

    const submitted = await store.getOrderById(order.order.id);
    expect(submitted?.paymentStatus).toBe("PROOF_SUBMITTED");
    expect(submitted?.orderStatus).toBe("PAYMENT_VERIFICATION");

    await store.markPaymentUnderReview(order.order.id, actor);
    const reviewed = await store.getOrderById(order.order.id);
    expect(reviewed?.paymentStatus).toBe("UNDER_REVIEW");

    const paid = await store.approvePayment(order.order.id, actor);
    expect(paid.paymentStatus).toBe("PAID");
    expect(paid.orderStatus).toBe("PAYMENT_CONFIRMED");
    expect(paid.paidAt).not.toBeNull();
    expect(paid.proofs[0]?.verificationStatus).toBe("APPROVED");

    await expect(store.rejectPayment(order.order.id, actor, "Terlambat")).rejects.toThrow(/lunas/i);
  });
});

describe("order status progression", () => {
  it("only allows valid paid-order transitions", async () => {
    const created = await store.createOrder({
      customerName: "Dewi Test",
      major: "Hukum",
      whatsappNumber: "628177777777",
      quantity: 1,
      notes: "",
      idempotencyKey: "idem-order-00000004",
    });

    await expect(store.updateOrderStatus(created.order.id, "PREPARING", actor)).rejects.toThrow(/lunas/i);

    await store.addPaymentProof(created.order.id, "/uploads/proof-test-2.png");
    await store.approvePayment(created.order.id, actor);

    const preparing = await store.updateOrderStatus(created.order.id, "PREPARING", actor);
    expect(preparing.orderStatus).toBe("PREPARING");

    const ready = await store.updateOrderStatus(created.order.id, "READY_FOR_PICKUP", actor);
    expect(ready.orderStatus).toBe("READY_FOR_PICKUP");

    const completed = await store.updateOrderStatus(created.order.id, "COMPLETED", actor);
    expect(completed.orderStatus).toBe("COMPLETED");

    await expect(store.updateOrderStatus(created.order.id, "PREPARING", actor)).rejects.toThrow();
  });
});

describe("public overview product mapping", () => {
  it("maps snake_case product columns to the camelCase public DTO", async () => {
    const overview = await store.getPublicOverview();
    expect(overview.product.isActive).toBe(true);
    expect(overview.product.imageUrl).toBe("/brand/product-placeholder.svg");
  });
});

describe("session and quota administration", () => {
  it("records activity for settings changes", async () => {
    await store.updateSettings(
      {
        ownerWhatsappNumbers: "6281234567890",
        reservationMinutes: 45,
        paymentFollowupMinutes: 20,
        autoCloseOnFull: true,
        defaultMinQuantity: 1,
        whatsappEnabled: true,
        maxProofSizeMb: 5,
        orderPrefix: "TST",
      },
      actor
    );

    const settings = await store.getSettings();
    expect(settings.reservationMinutes).toBe(45);
    expect(settings.orderPrefix).toBe("TST");

    const logs = await store.listActivity(20);
    expect(logs.some((log) => log.action === "settings.updated")).toBe(true);
  });
});
