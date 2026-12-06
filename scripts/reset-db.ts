/**
 * Deletes the local SQLite database and recreates it with fresh seed data.
 * Usage: npm run db:reset
 *
 * The seed keeps QRIS empty on purpose: upload a real QRIS from
 * /admin/qris before creating orders.
 */
import fs from "node:fs";
import path from "node:path";

const file = process.env.CEPLERCK_DB_PATH?.trim() || path.join(process.cwd(), ".data", "ceplerck.db");

for (const suffix of ["", "-wal", "-shm"]) {
  try {
    fs.rmSync(`${file}${suffix}`, { force: true });
  } catch {
    // ignore missing files / locked handles
  }
}

process.env.DATA_MODE = "local";

async function main() {
  const { getStore } = await import("../src/lib/store/index");
  const store = getStore();
  const [product, config, session] = await Promise.all([
    store.getProduct(),
    store.getPaymentConfig(),
    store.getActiveSession(),
  ]);

  console.log("CEPLERK local database reset.");
  console.log(`  file     : ${file}`);
  console.log(`  product  : ${product.name} (${product.price})`);
  console.log(`  session  : ${session?.sessionDate ?? "-"} @ ${session?.pickupLocation ?? "-"}`);
  console.log(`  admin    : ${process.env.ADMIN_EMAIL || "owner@ceplerck.id"}`);
  console.log(`  QRIS     : ${config.qrisImageUrl ? config.qrisImageUrl : "not set (upload via /admin/qris)"}`);
  console.log("Start the app with: npm run dev");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
