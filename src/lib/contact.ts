import { getStore } from "@/lib/store";
import { getWhatsAppConfig } from "@/lib/env";
import { normalizeWhatsApp } from "@/lib/format";

export async function firstOwnerNumber(): Promise<string | null> {
  try {
    const settings = await getStore().getSettings();
    const fromSettings = settings.ownerWhatsappNumbers
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    const fromEnv = getWhatsAppConfig().ownerNumbers;
    const first = [...fromEnv, ...fromSettings][0];
    return first ? normalizeWhatsApp(first) : null;
  } catch {
    return null;
  }
}
