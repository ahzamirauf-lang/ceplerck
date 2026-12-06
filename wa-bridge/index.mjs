/**
 * CEPLERK WhatsApp bridge (Baileys / WhatsApp Web).
 *
 * This is an UNOFFICIAL integration. It links a normal WhatsApp number by
 * scanning a QR code, then relays messages between WhatsApp and the CEPLERK
 * Next.js app:
 *
 *   WhatsApp  <--Baileys-->  this bridge  <--HTTP-->  /api/webhooks/whatsapp
 *                                        <--HTTP-->  src/lib/whatsapp/client.ts
 *
 * Run:  npm start        (inside wa-bridge/)
 * QR:   http://127.0.0.1:3001/qr
 */
import { createServer } from "node:http";
import { mkdir, readFile, writeFile, stat, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import makeWASocket, {
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  getContentType,
  useMultiFileAuthState,
} from "@whiskeysockets/baileys";
import pino from "pino";
import QRCode from "qrcode";
import qrcodeTerminal from "qrcode-terminal";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT ?? process.env.BRIDGE_PORT ?? 3001);
const HOST = process.env.BRIDGE_HOST ?? "127.0.0.1";
const SECRET = process.env.BRIDGE_SECRET ?? "";
const PUBLIC_URL = (process.env.BRIDGE_PUBLIC_URL ?? `http://${HOST}:${PORT}`).replace(/\/$/, "");
const WEBHOOK_URL =
  process.env.CEPLERCK_WEBHOOK_URL ?? "http://127.0.0.1:3000/api/webhooks/whatsapp";
const AUTH_DIR = path.resolve(__dirname, process.env.AUTH_DIR ?? "auth");
const MEDIA_DIR = path.resolve(__dirname, process.env.MEDIA_DIR ?? "media");
const DATA_DIR = path.resolve(__dirname, "data");
const BUTTONS_FILE = path.join(DATA_DIR, "buttons.json");
const LOG_LEVEL = process.env.BRIDGE_LOG_LEVEL ?? "silent";

const logger = pino({ level: LOG_LEVEL });

let sock = null;
let connected = false;
let currentUser = null;
let latestQr = null;
let latestQrAt = null;
let starting = false;
const messageKeys = new Map(); // message id -> WAMessageKey (for read receipts)
let buttonsByPhone = new Map(); // phone -> [{ id, title }]

// ── helpers ──────────────────────────────────────────────────
function toPhone(jid = "") {
  return String(jid).split("@")[0].split(":")[0].replace(/[^0-9]/g, "");
}

function toJid(phone) {
  return `${String(phone).replace(/[^0-9]/g, "")}@s.whatsapp.net`;
}

function unwrapMessage(message) {
  let m = message;
  for (let i = 0; i < 5 && m; i += 1) {
    if (m.ephemeralMessage?.message) m = m.ephemeralMessage.message;
    else if (m.viewOnceMessage?.message) m = m.viewOnceMessage.message;
    else if (m.viewOnceMessageV2?.message) m = m.viewOnceMessageV2.message;
    else if (m.viewOnceMessageV2Extension?.message) m = m.viewOnceMessageV2Extension.message;
    else if (m.documentWithCaptionMessage?.message) m = m.documentWithCaptionMessage.message;
    else break;
  }
  return m;
}

function extractText(content, type) {
  switch (type) {
    case "conversation":
      return content.conversation ?? "";
    case "extendedTextMessage":
      return content.extendedTextMessage?.text ?? "";
    case "imageMessage":
      return content.imageMessage?.caption ?? "";
    case "videoMessage":
      return content.videoMessage?.caption ?? "";
    case "buttonsResponseMessage":
      return content.buttonsResponseMessage?.selectedDisplayText ?? "";
    case "templateButtonReplyMessage":
      return content.templateButtonReplyMessage?.selectedDisplayText ?? "";
    case "listResponseMessage":
      return content.listResponseMessage?.title ?? "";
    default:
      return "";
  }
}

function buttonReplyFromContent(content, type) {
  if (type === "buttonsResponseMessage") {
    const b = content.buttonsResponseMessage;
    if (b?.selectedButtonId) return { id: b.selectedButtonId, title: b.selectedDisplayText ?? b.selectedButtonId };
  }
  if (type === "templateButtonReplyMessage") {
    const b = content.templateButtonReplyMessage;
    if (b?.selectedId) return { id: b.selectedId, title: b.selectedDisplayText ?? b.selectedId };
  }
  if (type === "listResponseMessage") {
    const b = content.listResponseMessage;
    const id = b?.singleSelectReply?.selectedRowId;
    if (id) return { id, title: b.title ?? id };
  }
  return null;
}

async function loadButtons() {
  try {
    const raw = await readFile(BUTTONS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    buttonsByPhone = new Map(Object.entries(parsed));
  } catch {
    buttonsByPhone = new Map();
  }
}

async function saveButtons() {
  try {
    await writeFile(BUTTONS_FILE, JSON.stringify(Object.fromEntries(buttonsByPhone)), "utf8");
  } catch (error) {
    console.error("[bridge] gagal menyimpan tombol:", error.message);
  }
}

function setButtons(phone, buttons) {
  const clean = buttons
    .filter((b) => b?.id)
    .map((b) => ({ id: b.id, title: b.title ?? b.id }));
  if (!clean.length) return;
  buttonsByPhone.set(phone, clean);
  saveButtons();
}

function mapButtonReply(phone, text) {
  const value = String(text).trim();
  const list = buttonsByPhone.get(phone);
  if (!list?.length) return null;
  if (/^\d+$/.test(value)) {
    const index = Number(value) - 1;
    if (index >= 0 && index < list.length) return list[index];
  }
  const byTitle = list.find((b) => b.title.toLowerCase() === value.toLowerCase());
  return byTitle ?? null;
}

function contentTypeFor(file) {
  const ext = path.extname(file).toLowerCase();
  const map = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".mp4": "video/mp4",
    ".ogg": "audio/ogg",
    ".mp3": "audio/mpeg",
  };
  return map[ext] ?? "application/octet-stream";
}

// ── WhatsApp connection ──────────────────────────────────────
async function forwardToCeplerck(payload) {
  try {
    const res = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-bridge-secret": SECRET,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("[bridge] webhook ditolak", res.status, detail.slice(0, 300));
    }
  } catch (error) {
    console.error("[bridge] gagal meneruskan pesan ke CEPLERK:", error.message);
  }
}

async function handleInboundImage(message, id, content) {
  const mime = content.imageMessage?.mimetype ?? "image/jpeg";
  const ext = (mime.split("/")[1] ?? "jpg").replace("jpeg", "jpg").split(";")[0];
  const fileName = `${id.replace(/[^a-zA-Z0-9_-]/g, "_")}.${ext}`;
  const buffer = await downloadMediaMessage(
    message,
    "buffer",
    {},
    { logger, reuploadRequest: sock?.updateMediaMessage }
  );
  await writeFile(path.join(MEDIA_DIR, fileName), buffer);
  return {
    id: `${PUBLIC_URL}/media/${fileName}`,
    mime_type: mime,
    caption: content.imageMessage?.caption ?? "",
  };
}

async function handleUpsert(event) {
  if (event.type !== "notify") return;
  for (const message of event.messages) {
    try {
      if (message.key.fromMe) continue;
      const jid = message.key.remoteJid ?? "";
      const altJid = message.key.remoteJidAlt ?? "";
      const directJid = jid.endsWith("@s.whatsapp.net")
        ? jid
        : jid.endsWith("@lid") && altJid.endsWith("@s.whatsapp.net")
          ? altJid
          : "";
      if (!directJid) continue; // skip groups, status, broadcast

      const from = toPhone(directJid);
      const id = message.key.id;
      if (!id) continue;
      messageKeys.set(id, message.key);

      const content = unwrapMessage(message.message);
      if (!content) continue;
      const contentType = getContentType(content);
      if (!contentType) continue;

      let normalized = null;

      if (contentType === "imageMessage") {
        const image = await handleInboundImage(message, id, content);
        normalized = { id, from: from, type: "image", image };
      } else {
        const reply = buttonReplyFromContent(content, contentType);
        const text = extractText(content, contentType).trim();

        if (reply?.id) {
          normalized = {
            id,
            from: from,
            type: "interactive",
            interactive: {
              type: "button_reply",
              button_reply: { id: reply.id, title: reply.title ?? reply.id },
            },
          };
        } else if (text) {
          const mapped = mapButtonReply(from, text);
          if (mapped) {
            normalized = {
              id,
              from: from,
              type: "interactive",
              interactive: {
                type: "button_reply",
                button_reply: { id: mapped.id, title: mapped.title },
              },
            };
          } else {
            normalized = { id, from: from, type: "text", text: { body: text } };
          }
        }
      }

      if (!normalized) continue;
      await forwardToCeplerck({
        object: "whatsapp_business_account",
        entry: [
          {
            changes: [
              {
                field: "messages",
                value: {
                  messaging_product: "whatsapp",
                  metadata: { phone_number_id: "baileys-bridge" },
                  messages: [normalized],
                },
              },
            ],
          },
        ],
      });
    } catch (error) {
      console.error("[bridge] gagal memproses pesan masuk:", error.message);
    }
  }
}

async function handleStatusUpdates(updates) {
  const map = { 2: "sent", 3: "delivered", 4: "read", 5: "read" };
  for (const update of updates) {
    const id = update.key?.id;
    const status = map[update.update?.status];
    if (!id || !status) continue;
    await forwardToCeplerck({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                statuses: [{ id, status, timestamp: String(Math.floor(Date.now() / 1000)) }],
              },
            },
          ],
        },
      ],
    });
  }
}

async function resolveJid(number) {
  const digits = String(number).replace(/[^0-9]/g, "");
  if (!digits) throw new Error("Nomor WhatsApp kosong.");
  try {
    const [info] = await sock.onWhatsApp(digits);
    if (info?.exists && info.jid) return info.jid;
    if (info?.jid && info.exists !== false) return info.jid;
  } catch (error) {
    console.error("[bridge] onWhatsApp gagal untuk", digits, "-", error.message);
  }
  // Fallback: direct JID. Works for numbers whose server variant is default.
  return `${digits}@s.whatsapp.net`;
}

async function sendPayload(to, payload) {
  if (!sock || !connected) throw new Error("WhatsApp belum terhubung. Scan QR terlebih dahulu.");
  const jid = await resolveJid(to);
  const type = payload?.type;

  if (type === "text") {
    const body = payload.text?.body ?? "";
    const sent = await sock.sendMessage(jid, { text: body });
    if (sent?.key?.id) messageKeys.set(sent.key.id, sent.key);
    return sent?.key?.id ?? null;
  }

  if (type === "image") {
    const url = payload.image?.link;
    if (!url) throw new Error("URL gambar kosong.");
    const caption = payload.image?.caption ?? "";
    const sent = await sock.sendMessage(jid, { image: { url }, caption });
    if (sent?.key?.id) messageKeys.set(sent.key.id, sent.key);
    return sent?.key?.id ?? null;
  }

  if (type === "interactive") {
    const body = payload.interactive?.body?.text ?? "";
    const footer = payload.interactive?.footer?.text ?? "";
    const buttons = payload.interactive?.action?.buttons ?? [];
    const lines = buttons.map((button, index) => {
      const reply = button?.reply ?? button ?? {};
      return `${index + 1}. ${reply.title ?? reply.id ?? "Pilihan"}`;
    });
    const text = `${body}${footer ? `\n\n${footer}` : ""}\n\n${lines.join("\n")}\n\nBalas angka pilihan.`;
    const sent = await sock.sendMessage(jid, { text });
    if (sent?.key?.id) messageKeys.set(sent.key.id, sent.key);
    setButtons(
      String(to).replace(/[^0-9]/g, ""),
      buttons.map((button) => {
        const reply = button?.reply ?? button ?? {};
        return { id: reply.id, title: reply.title };
      })
    );
    return sent?.key?.id ?? null;
  }

  throw new Error(`Tipe pesan tidak didukung: ${type ?? "unknown"}`);
}

async function start() {
  if (starting) return;
  starting = true;

  await mkdir(AUTH_DIR, { recursive: true });
  await mkdir(MEDIA_DIR, { recursive: true });
  await mkdir(DATA_DIR, { recursive: true });
  await loadButtons();

  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  let version;
  try {
    ({ version } = await fetchLatestBaileysVersion());
  } catch {
    // fall back to the bundled version
  }

  sock = makeWASocket({
    ...(version ? { version } : {}),
    auth: state,
    logger: pino({ level: LOG_LEVEL }),
    printQRInTerminal: false,
    browser: ["CEPLERK Bridge", "Chrome", "1.0.0"],
    syncFullHistory: false,
    markOnlineOnConnect: false,
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      latestQr = qr;
      latestQrAt = new Date().toISOString();
      console.log(`\n[bridge] QR baru. Buka ${PUBLIC_URL}/qr atau scan di terminal.\n`);
      qrcodeTerminal.generate(qr, { small: true });
    }

    if (connection === "open") {
      connected = true;
      latestQr = null;
      currentUser = sock.user ?? null;
      console.log(`[bridge] terhubung sebagai ${currentUser?.id ?? "unknown"}`);
      starting = false;
    }

    if (connection === "close") {
      connected = false;
      starting = false;
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        console.error("[bridge] sesi logout. Menghapus sesi lama dan membuat QR baru...");
        currentUser = null;
        rm(AUTH_DIR, { recursive: true, force: true })
          .catch((error) => console.error("[bridge] gagal hapus auth:", error.message))
          .finally(() => {
            setTimeout(() => {
              start().catch((error) => console.error("[bridge] restart gagal:", error.message));
            }, 3000);
          });
        return;
      }
      console.log(`[bridge] koneksi tertutup (${code ?? "unknown"}), mencoba ulang...`);
      setTimeout(() => {
        start().catch((error) => console.error("[bridge] reconnect gagal:", error.message));
      }, 3000);
    }
  });

  sock.ev.on("messages.upsert", (event) => {
    handleUpsert(event).catch((error) =>
      console.error("[bridge] messages.upsert error:", error.message)
    );
  });

  sock.ev.on("messages.update", (updates) => {
    handleStatusUpdates(updates).catch((error) =>
      console.error("[bridge] messages.update error:", error.message)
    );
  });
}

// ── HTTP server ──────────────────────────────────────────────
function json(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function html(res, statusCode, body) {
  res.writeHead(statusCode, { "Content-Type": "text/html; charset=utf-8" });
  res.end(body);
}

function authorized(req) {
  if (!SECRET) return true; // local-only default; set BRIDGE_SECRET in production
  return req.headers["x-bridge-secret"] === SECRET;
}

async function readJson(req) {
  const limit = 2 * 1024 * 1024;
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error("Payload terlalu besar.");
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

async function serveMedia(res, pathname) {
  const name = path.basename(decodeURIComponent(pathname.slice("/media/".length)));
  if (!name || name.startsWith(".")) {
    json(res, 400, { ok: false, error: "Nama file tidak valid." });
    return;
  }
  const file = path.join(MEDIA_DIR, name);
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error("not a file");
    const data = await readFile(file);
    res.writeHead(200, {
      "Content-Type": contentTypeFor(file),
      "Content-Length": data.length,
      "Cache-Control": "private, max-age=3600",
    });
    res.end(data);
  } catch {
    json(res, 404, { ok: false, error: "Media tidak ditemukan." });
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", PUBLIC_URL);
  const pathname = url.pathname;

  try {
    if (req.method === "GET" && pathname === "/health") {
      json(res, 200, {
        ok: true,
        connected,
        user: currentUser?.id ?? null,
        qr: Boolean(latestQr),
        qrAt: latestQrAt,
        pendingButtonMaps: buttonsByPhone.size,
      });
      return;
    }

    if (req.method === "GET" && pathname === "/qr") {
      if (connected) {
        html(
          res,
          200,
          `<!doctype html><meta charset="utf-8"><title>CEPLERK WA Bridge</title>
           <body style="font-family:system-ui;background:#111;color:#eee;display:grid;place-items:center;height:100vh;margin:0">
           <div style="text-align:center"><h2>✅ WhatsApp terhubung</h2><p>${currentUser?.id ?? ""}</p>
           <p><a style="color:#f87171" href="/health">/health</a></p></div></body>`
        );
        return;
      }
      if (!latestQr) {
        html(
          res,
          200,
          `<!doctype html><meta charset="utf-8"><title>CEPLERK WA Bridge</title>
           <meta http-equiv="refresh" content="3">
           <body style="font-family:system-ui;background:#111;color:#eee;display:grid;place-items:center;height:100vh;margin:0">
           <div style="text-align:center"><h2>Menunggu QR…</h2><p>Halaman ini refresh otomatis.</p></div></body>`
        );
        return;
      }
      const dataUrl = await QRCode.toDataURL(latestQr, { margin: 1, width: 320 });
      html(
        res,
        200,
        `<!doctype html><meta charset="utf-8"><title>CEPLERK WA Bridge</title>
         <meta http-equiv="refresh" content="20">
         <body style="font-family:system-ui;background:#111;color:#eee;display:grid;place-items:center;min-height:100vh;margin:0">
         <div style="text-align:center;padding:24px">
           <h2>Scan QR CEPLERK</h2>
           <p>WhatsApp → Perangkat Tertaut → Tautkan perangkat</p>
           <img alt="QR WhatsApp" src="${dataUrl}" style="width:320px;height:320px;background:#fff;padding:12px;border-radius:16px">
           <p style="opacity:.7;font-size:13px">QR diperbarui otomatis setiap 20 detik.</p>
         </div></body>`
      );
      return;
    }

    if (req.method === "GET" && pathname.startsWith("/media/")) {
      await serveMedia(res, pathname);
      return;
    }

    if (req.method === "POST" && pathname === "/send") {
      if (!authorized(req)) {
        json(res, 401, { ok: false, error: "Unauthorized" });
        return;
      }
      const body = await readJson(req);
      if (!body?.to || !body?.payload) {
        json(res, 400, { ok: false, error: "Field 'to' dan 'payload' wajib diisi." });
        return;
      }
      try {
        const messageId = await sendPayload(body.to, body.payload);
        json(res, 200, { ok: true, messageId });
      } catch (error) {
        json(res, 500, { ok: false, error: error.message });
      }
      return;
    }

    if (req.method === "POST" && pathname === "/read") {
      if (!authorized(req)) {
        json(res, 401, { ok: false, error: "Unauthorized" });
        return;
      }
      const body = await readJson(req);
      const key = body?.messageId ? messageKeys.get(body.messageId) : null;
      if (key && sock) {
        try {
          await sock.readMessages([key]);
        } catch (error) {
          console.error("[bridge] readMessages gagal:", error.message);
        }
      }
      json(res, 200, { ok: true });
      return;
    }

    json(res, 404, { ok: false, error: "Not found" });
  } catch (error) {
    console.error("[bridge] HTTP error:", error.message);
    if (!res.headersSent) json(res, 500, { ok: false, error: "Internal error" });
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[bridge] HTTP siap di http://${HOST}:${PORT}`);
  console.log(`[bridge] QR: ${PUBLIC_URL}/qr`);
  if (!SECRET) {
    console.warn("[bridge] BRIDGE_SECRET kosong — hanya aman untuk localhost.");
  }
  start().catch((error) => {
    console.error("[bridge] gagal memulai WhatsApp:", error);
    process.exit(1);
  });
});

function shutdown(signal) {
  console.log(`\n[bridge] ${signal} diterima, menutup...`);
  server.close();
  try {
    sock?.end(undefined);
  } catch {
    // ignore
  }
  setTimeout(() => process.exit(0), 300);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
