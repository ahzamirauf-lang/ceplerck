/**
 * End-to-end smoke test against a running server.
 *
 *   npm run build
 *   npm start -- -p 3210        (with a throwaway CEPLERCK_DB_PATH)
 *   BASE_URL=http://localhost:3210 npm run test:e2e
 *
 * Requires: DATA_MODE=local (or a seeded Supabase project), a fresh/known
 * admin password, and an empty QRIS so the guard can be verified.
 */
import assert from "node:assert/strict";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const EMAIL = process.env.ADMIN_EMAIL || "owner@ceplerck.id";
const PASSWORD = process.env.ADMIN_PASSWORD || "ceplerck123";
const OWNER_PHONE = process.env.OWNER_PHONE || "6281234567890";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=",
  "base64"
);

let cookie = "";
let passed = 0;

function ok(name) {
  passed += 1;
  console.log(`  ✓ ${name}`);
}

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (cookie) headers.cookie = cookie;
  if (options.body && !(options.body instanceof FormData)) {
    headers["content-type"] = "application/json";
  }
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
    redirect: "manual",
  });
  const setCookies = res.headers.getSetCookie?.() ?? [];
  for (const value of setCookies) {
    const pair = value.split(";")[0];
    if (pair.startsWith("ceplerck_admin=")) cookie = pair;
  }
  return res;
}

async function json(res) {
  return res.json().catch(() => ({}));
}

async function expectStatus(res, expected, label) {
  if (res.status !== expected) {
    const text = await res.text().catch(() => "");
    throw new Error(`${label}: expected HTTP ${expected}, got ${res.status}. ${text}`);
  }
}

function photoForm(field, extra = {}) {
  const form = new FormData();
  form.set(field, new Blob([PNG], { type: "image/png" }), "evidence.png");
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  return form;
}

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`${BASE}/api/public/overview`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Server at ${BASE} did not become ready`);
}

console.log(`CEPLERK smoke test → ${BASE}`);
await waitForServer();
ok("server ready");

// 1. Public overview
const overviewRes = await request("/api/public/overview");
assert.equal(overviewRes.status, 200);
const overview = await json(overviewRes);
assert.ok(overview.product?.name);
assert.ok(overview.session?.sessionDate);
ok("public overview returns product and active session");

// 2. QRIS guard: fresh DB has no QRIS
if (overview.paymentAvailable) {
  console.log("  ! QRIS already present; skipping the empty-QRIS guard assertion");
} else {
  const blocked = await request("/api/orders", {
    method: "POST",
    body: JSON.stringify({
      customerName: "Smoke Guard",
      major: "Informatika",
      whatsappNumber: "628110000001",
      quantity: 1,
      notes: "",
      idempotencyKey: `smoke-guard-${Date.now()}`,
    }),
  });
  assert.ok([400, 409].includes(blocked.status), `expected QRIS block, got ${blocked.status}`);
  const blockedBody = await json(blocked);
  assert.match(blockedBody.error || "", /qris|pembayaran/i);
  ok("order creation is blocked while QRIS is empty");
}

// 3. Admin login
const login = await request("/api/admin/login", {
  method: "POST",
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
});
await expectStatus(login, 200, "admin login");
assert.ok(cookie, "admin cookie was not set");
ok("admin login sets a session cookie");

const savedCookie = cookie;
cookie = "";
const unauthorized = await request("/api/admin/settings", {
  method: "POST",
  body: JSON.stringify({}),
});
cookie = savedCookie;
assert.equal(unauthorized.status, 401);
ok("admin API rejects unauthenticated requests");

// 4. Upload QRIS
const qrisForm = photoForm("qris", {
  paymentInstructions: "1. Scan QRIS\n2. Bayar sesuai total\n3. Unggah bukti",
});
const qrisRes = await request("/api/admin/qris", { method: "POST", body: qrisForm });
await expectStatus(qrisRes, 200, "QRIS upload");
const qrisBody = await json(qrisRes);
assert.ok(qrisBody.config?.qrisImageUrl);
ok("admin can upload a QRIS image");

// 5. Create order
const orderKey = `smoke-order-${Date.now()}`;
const orderRes = await request("/api/orders", {
  method: "POST",
  body: JSON.stringify({
    customerName: "Smoke Customer",
    major: "Sistem Informasi",
    whatsappNumber: "628110000002",
    quantity: 2,
    notes: "Pedas sedang",
    idempotencyKey: orderKey,
  }),
});
await expectStatus(orderRes, 200, "order creation");
const order = await json(orderRes);
assert.ok(order.orderNumber);
assert.ok(order.token);
assert.equal(order.totalPrice, order.unitPrice * 2);
ok(`order created (${order.orderNumber}) with snapshot pricing`);

// 6. Idempotent repeat
const repeat = await json(
  await request("/api/orders", {
    method: "POST",
    body: JSON.stringify({
      customerName: "Smoke Customer",
      major: "Sistem Informasi",
      whatsappNumber: "628110000002",
      quantity: 2,
      notes: "Pedas sedang",
      idempotencyKey: orderKey,
    }),
  })
);
assert.equal(repeat.orderNumber, order.orderNumber);
ok("repeated idempotency key returns the same order");

// 7. Payment page token gating
const noToken = await request(`/payment/${encodeURIComponent(order.orderNumber)}`);
const noTokenHtml = await noToken.text();
assert.match(noTokenHtml, /Link pembayaran tidak valid/i);
const withToken = await request(
  `/payment/${encodeURIComponent(order.orderNumber)}?token=${encodeURIComponent(order.token)}`
);
assert.equal(withToken.status, 200);
assert.match(await withToken.text(), /Pembayaran pesanan|Pesanan sudah lunas|Selesaikan pembayaran/i);
ok("payment page requires the tracking token");

// 8. Proof upload
const proofForm = photoForm("file", {
  orderNumber: order.orderNumber,
  token: order.token,
});
const proofRes = await request("/api/proof", { method: "POST", body: proofForm });
await expectStatus(proofRes, 200, "proof upload");
const proof = await json(proofRes);
assert.equal(proof.paymentStatus, "PROOF_SUBMITTED");
ok("customer can upload payment proof");

// 9. Status endpoint
const statusRes = await request(
  `/api/orders/${encodeURIComponent(order.orderNumber)}/status?token=${encodeURIComponent(order.token)}`
);
assert.equal(statusRes.status, 200);
const status = await json(statusRes);
assert.equal(status.paymentStatus, "PROOF_SUBMITTED");
ok("status endpoint reflects proof submission");

// 9b. Confirmation button and processing page after proof upload
const proofPaymentPage = await request(
  `/payment/${encodeURIComponent(order.orderNumber)}?token=${encodeURIComponent(order.token)}`
);
assert.match(await proofPaymentPage.text(), /Konfirmasi pembayaran/i);
const proofTrackingPage = await request(
  `/tracking/${encodeURIComponent(order.orderNumber)}?token=${encodeURIComponent(order.token)}&confirmed=1`
);
const proofTrackingHtml = await proofTrackingPage.text();
assert.match(proofTrackingHtml, /Pesanan sedang diproses/i);
assert.match(proofTrackingHtml, /Konfirmasi diterima/i);
ok("confirmation button opens the processing status page");

// 10. Admin order list → order id → approve
const ordersHtml = await (await request(`/admin/orders?search=${encodeURIComponent(order.orderNumber)}`)).text();
const idMatch = ordersHtml.match(/\/admin\/orders\/([0-9a-f-]{36})/);
assert.ok(idMatch, "could not find the admin order id in the orders page");
const orderId = idMatch[1];
const approve = await request(`/api/admin/orders/${orderId}/action`, {
  method: "POST",
  body: JSON.stringify({ action: "approve" }),
});
await expectStatus(approve, 200, "approve payment");
const approved = await json(approve);
assert.equal(approved.paymentStatus, "PAID");
assert.equal(approved.orderStatus, "PAYMENT_CONFIRMED");
ok("admin can approve payment");

// 11. Paid order cannot be cancelled by the customer
const cancelPaid = await request(`/api/orders/${encodeURIComponent(order.orderNumber)}/cancel`, {
  method: "POST",
  body: JSON.stringify({ token: order.token, reason: "Smoke test" }),
});
assert.equal(cancelPaid.status, 409);
ok("paid orders cannot be cancelled by the customer");

// 12. New order can be cancelled and returns quota
const before = await json(await request("/api/public/overview"));
const cancelKey = `smoke-cancel-${Date.now()}`;
const cancelOrder = await json(
  await request("/api/orders", {
    method: "POST",
    body: JSON.stringify({
      customerName: "Smoke Cancel",
      major: "Akuntansi",
      whatsappNumber: "628110000003",
      quantity: 1,
      notes: "",
      idempotencyKey: cancelKey,
    }),
  })
);
const cancelRes = await request(`/api/orders/${encodeURIComponent(cancelOrder.orderNumber)}/cancel`, {
  method: "POST",
  body: JSON.stringify({ token: cancelOrder.token, reason: "Salah input" }),
});
await expectStatus(cancelRes, 200, "customer cancel");
const cancelled = await json(cancelRes);
assert.equal(cancelled.orderStatus, "CANCELLED");
const after = await json(await request("/api/public/overview"));
assert.equal(after.stats.remaining, before.stats.remaining);
ok("customer cancellation restores quota");

// 13. Tracking lookup
const tracking = await request("/api/tracking", {
  method: "POST",
  body: JSON.stringify({ orderNumber: order.orderNumber, whatsappNumber: "628110000002" }),
});
assert.equal(tracking.status, 200);
assert.match((await json(tracking)).url, /\/tracking\//);
ok("tracking lookup resolves the order");

// 14. Admin pages render
for (const path of ["/admin", "/admin/orders", "/admin/pickup", "/admin/products", "/admin/qris", "/admin/settings", "/admin/whatsapp", "/admin/activity"]) {
  const res = await request(path);
  assert.equal(res.status, 200, `${path} returned ${res.status}`);
}
ok("all protected admin pages render");

// 15. WhatsApp simulator (owner command)
const wa = await request("/api/admin/simulate-whatsapp", {
  method: "POST",
  body: JSON.stringify({ phoneNumber: OWNER_PHONE, text: "/summary", mode: "inbound" }),
});
await expectStatus(wa, 200, "WhatsApp simulator");
const waHtml = await (await request("/admin/whatsapp")).text();
assert.match(waHtml, /SUMMARY/);
ok("owner WhatsApp command runs through the real bot pipeline");

// 16. Cron endpoint (requires CRON_SECRET in production)
if (process.env.CRON_SECRET) {
  const cron = await request("/api/cron/expire", {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
  });
  await expectStatus(cron, 200, "cron expiry");
  ok("cron expiry endpoint runs with the configured secret");
} else {
  console.log("  ! CRON_SECRET not set; skipping authenticated cron check");
}

// 17. Re-upload QRIS removal guard
const removeQris = new FormData();
removeQris.set("paymentInstructions", "Pembayaran ditutup sementara.");
removeQris.set("removeQris", "true");
const removeRes = await request("/api/admin/qris", { method: "POST", body: removeQris });
assert.equal(removeRes.status, 200);
const blockedAgain = await request("/api/orders", {
  method: "POST",
  body: JSON.stringify({
    customerName: "Smoke Guard 2",
    major: "Informatika",
    whatsappNumber: "628110000004",
    quantity: 1,
    notes: "",
    idempotencyKey: `smoke-guard-2-${Date.now()}`,
  }),
});
assert.ok([400, 409].includes(blockedAgain.status));
ok("removing QRIS re-blocks new orders");

console.log(`\nSmoke test passed: ${passed} checks.`);
