import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

// Give every test worker its own throwaway SQLite database.
process.env.CEPLERCK_DB_PATH = path.join(
  os.tmpdir(),
  `ceplerck-test-${process.pid}-${randomUUID()}.db`
);
process.env.DATA_MODE = "local";
process.env.ADMIN_PASSWORD = "test-password";
process.env.AUTH_SECRET = "test-secret-0123456789-abcdefghijklmnop";
