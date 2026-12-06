import { normalizeWhatsApp } from "@/lib/format";
import {
  getWhatsAppBridgeSecret,
  getWhatsAppBridgeUrl,
  getWhatsAppConfig,
  getWhatsAppTransport,
  isWhatsAppConfigured,
} from "@/lib/env";
import { getStore } from "@/lib/store";

const API_VERSION = process.env.WHATSAPP_API_VERSION?.trim() || "v23.0";

export interface SendResult {
  ok: boolean;
  messageId: string | null;
  simulated: boolean;
  error?: string;
}

interface Button {
  id: string;
  title: string;
}

interface SendContext {
  messageType: string;
  orderId?: string | null;
  body: string;
}

async function dispatch(
  phone: string,
  payload: Record<string, unknown>,
  ctx: SendContext
): Promise<SendResult> {
  const store = getStore();
  const to = normalizeWhatsApp(phone);
  const settings = await store.getSettings().catch(() => null);
  const transport = getWhatsAppTransport();

  const record = (status: string, messageId: string | null) =>
    store
      .recordWhatsAppMessage({
        orderId: ctx.orderId ?? null,
        phoneNumber: to,
        messageType: ctx.messageType,
        direction: "OUTBOUND",
        messageId,
        deliveryStatus: status,
        body: ctx.body,
      })
      .catch(() => undefined);

  if (!isWhatsAppConfigured() || !settings?.whatsappEnabled) {
    await record("simulated", null);
    return { ok: true, messageId: null, simulated: true };
  }

  try {
    if (transport === "baileys") {
      const res = await fetch(`${getWhatsAppBridgeUrl()}/send`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-bridge-secret": getWhatsAppBridgeSecret(),
        },
        body: JSON.stringify({ to, payload }),
        signal: AbortSignal.timeout(20_000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        messageId?: string | null;
        error?: string;
      };
      if (!res.ok || json.ok === false) {
        await record("failed", null);
        return {
          ok: false,
          messageId: null,
          simulated: false,
          error: json.error ?? `HTTP ${res.status}`,
        };
      }
      const messageId = json.messageId ?? null;
      await record("sent", messageId);
      return { ok: true, messageId, simulated: false };
    }

    const config = getWhatsAppConfig();
    const res = await fetch(`https://graph.facebook.com/${API_VERSION}/${config.phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messaging_product: "whatsapp", to, ...payload }),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id: string }>;
      error?: { message?: string };
    };
    if (!res.ok) {
      const message = json.error?.message ?? `HTTP ${res.status}`;
      await record("failed", null);
      return { ok: false, messageId: null, simulated: false, error: message };
    }
    const messageId = json.messages?.[0]?.id ?? null;
    await record("sent", messageId);
    return { ok: true, messageId, simulated: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengirim WhatsApp";
    await record("failed", null);
    return { ok: false, messageId: null, simulated: false, error: message };
  }
}

export async function sendWhatsAppText(
  phone: string,
  body: string,
  options: { messageType?: string; orderId?: string | null } = {}
): Promise<SendResult> {
  return dispatch(
    phone,
    { type: "text", text: { preview_url: true, body } },
    { messageType: options.messageType ?? "text", orderId: options.orderId, body }
  );
}

export async function sendWhatsAppButtons(
  phone: string,
  body: string,
  buttons: Button[],
  options: { messageType?: string; orderId?: string | null; footer?: string } = {}
): Promise<SendResult> {
  const safeButtons = buttons.slice(0, 3).map((b) => ({ ...b, title: b.title.slice(0, 20) }));
  const logBody = `${body}\n\n${safeButtons.map((b) => `[${b.title}]`).join(" ")}`;
  return dispatch(
    phone,
    {
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: body.slice(0, 1024) },
        ...(options.footer ? { footer: { text: options.footer.slice(0, 60) } } : {}),
        action: {
          buttons: safeButtons.map((b) => ({
            type: "reply",
            reply: { id: b.id, title: b.title },
          })),
        },
      },
    },
    { messageType: options.messageType ?? "interactive", orderId: options.orderId, body: logBody }
  );
}

export async function sendWhatsAppImage(
  phone: string,
  imageUrl: string,
  caption: string,
  options: { messageType?: string; orderId?: string | null } = {}
): Promise<SendResult> {
  return dispatch(
    phone,
    { type: "image", image: { link: imageUrl, caption: caption.slice(0, 1024) } },
    { messageType: options.messageType ?? "image", orderId: options.orderId, body: caption }
  );
}

export async function markWhatsAppRead(messageId: string): Promise<void> {
  if (!isWhatsAppConfigured()) return;
  if (getWhatsAppTransport() === "baileys") {
    try {
      await fetch(`${getWhatsAppBridgeUrl()}/read`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-bridge-secret": getWhatsAppBridgeSecret(),
        },
        body: JSON.stringify({ messageId }),
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      // non-fatal
    }
    return;
  }
  try {
    const config = getWhatsAppConfig();
    await fetch(`https://graph.facebook.com/${API_VERSION}/${config.phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: messageId }),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    // non-fatal
  }
}

export async function downloadWhatsAppMedia(mediaId: string): Promise<{ buffer: Buffer; mime: string }> {
  // Baileys bridge exposes inbound media as an HTTP URL; Meta uses a media id.
  if (/^https?:\/\//i.test(mediaId)) {
    const res = await fetch(mediaId, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error("Gagal mengunduh media WhatsApp.");
    return {
      buffer: Buffer.from(await res.arrayBuffer()),
      mime: res.headers.get("content-type")?.split(";")[0] ?? "image/jpeg",
    };
  }
  if (!isWhatsAppConfigured()) throw new Error("WhatsApp belum dikonfigurasi.");
  const config = getWhatsAppConfig();
  const metaRes = await fetch(`https://graph.facebook.com/${API_VERSION}/${mediaId}`, {
    headers: { Authorization: `Bearer ${config.accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  const meta = (await metaRes.json()) as { url?: string; mime_type?: string; error?: { message?: string } };
  if (!metaRes.ok || !meta.url) {
    throw new Error(meta.error?.message ?? "Gagal mengambil media WhatsApp.");
  }
  const fileRes = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${config.accessToken}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!fileRes.ok) throw new Error("Gagal mengunduh media WhatsApp.");
  const buffer = Buffer.from(await fileRes.arrayBuffer());
  return { buffer, mime: meta.mime_type ?? "image/jpeg" };
}
