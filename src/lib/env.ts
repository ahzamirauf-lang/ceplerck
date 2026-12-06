const isServer = typeof window === "undefined";

export function env(name: string, fallback = ""): string {
  if (!isServer) return fallback;
  return process.env[name]?.trim() || fallback;
}

export function getSupabaseUrl(): string {
  return env("NEXT_PUBLIC_SUPABASE_URL");
}

export function getSupabaseAnonKey(): string {
  return env("NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

export function getSupabaseServiceKey(): string {
  return env("SUPABASE_SERVICE_ROLE_KEY");
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseAnonKey() && getSupabaseServiceKey());
}

export function getDataMode(): "local" | "supabase" {
  const forced = env("DATA_MODE", "auto").toLowerCase();
  if (forced === "supabase") return "supabase";
  if (forced === "local") return "local";
  return isSupabaseConfigured() ? "supabase" : "local";
}

export function getAppUrl(): string {
  return env("NEXT_PUBLIC_APP_URL", "http://localhost:3000").replace(/\/$/, "");
}

export function getAuthSecret(): string {
  return env("AUTH_SECRET", env("SUPABASE_SERVICE_ROLE_KEY", "ceplerck-dev-secret-change-me"));
}

export function getAdminDevPassword(): string {
  return env("ADMIN_PASSWORD", "ceplerck123");
}

export function getCronSecret(): string {
  return env("CRON_SECRET");
}

export type WhatsAppTransport = "cloud" | "baileys";

export function getWhatsAppTransport(): WhatsAppTransport {
  return env("WHATSAPP_TRANSPORT", "cloud").toLowerCase() === "baileys" ? "baileys" : "cloud";
}

export function getWhatsAppBridgeUrl(): string {
  return env("WHATSAPP_BRIDGE_URL", "http://127.0.0.1:3001").replace(/\/$/, "");
}

export function getWhatsAppBridgeSecret(): string {
  return env("WHATSAPP_BRIDGE_SECRET");
}

export function getWhatsAppConfig() {
  return {
    transport: getWhatsAppTransport(),
    accessToken: env("WHATSAPP_ACCESS_TOKEN"),
    phoneNumberId: env("WHATSAPP_PHONE_NUMBER_ID"),
    businessAccountId: env("WHATSAPP_BUSINESS_ACCOUNT_ID"),
    verifyToken: env("WHATSAPP_VERIFY_TOKEN"),
    appSecret: env("WHATSAPP_APP_SECRET"),
    bridgeUrl: getWhatsAppBridgeUrl(),
    bridgeSecret: getWhatsAppBridgeSecret(),
    ownerNumbers: env("WHATSAPP_OWNER_NUMBER")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

// The number the Baileys bridge is linked to — customers must chat this first
// so that Baileys/WhatsApp Web allows outbound messages to reach them.
export function getWhatsAppBotNumber(): string {
  const explicit = env("WHATSAPP_BOT_NUMBER");
  if (explicit) return explicit.replace(/\D/g, "");
  const fallback = getWhatsAppConfig().ownerNumbers[0] ?? "";
  return fallback.replace(/\D/g, "");
}

export function isWhatsAppConfigured(): boolean {
  const c = getWhatsAppConfig();
  if (c.transport === "baileys") return Boolean(c.bridgeUrl && c.bridgeSecret);
  return Boolean(c.accessToken && c.phoneNumberId);
}

export function getPublicConfig() {
  return {
    appUrl: getAppUrl(),
    supabaseUrl: getSupabaseUrl(),
    supabaseAnonKey: getSupabaseAnonKey(),
    mode: getDataMode(),
  };
}
