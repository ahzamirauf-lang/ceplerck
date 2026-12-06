import { getStore } from "@/lib/store";
import { toPublicDTO } from "@/lib/public";
import { OrderPageClient } from "@/components/customer/order-page-client";
import { SetupError } from "@/components/customer/setup-error";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pesan Ayam Geprek" };

export default async function OrderPage() {
  try {
    const overview = await getStore().getPublicOverview();
    return <OrderPageClient initial={toPublicDTO(overview)} />;
  } catch (error) {
    return <SetupError message={error instanceof Error ? error.message : "Database belum siap."} />;
  }
}
