import { getStore } from "@/lib/store";
import { toPublicDTO } from "@/lib/public";
import { getWhatsAppBotNumber } from "@/lib/env";
import { OrderPageClient } from "@/components/customer/order-page-client";
import { SetupError } from "@/components/customer/setup-error";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pesan Ayam Geprek" };

export default async function OrderPage() {
  try {
    const overview = await getStore().getPublicOverview();
    const botNumber = getWhatsAppBotNumber() || null;
    return <OrderPageClient initial={toPublicDTO(overview)} botNumber={botNumber} />;
  } catch (error) {
    return <SetupError message={error instanceof Error ? error.message : "Database belum siap."} />;
  }
}
