import { getStore } from "@/lib/store";
import { toPublicDTO } from "@/lib/public";
import { Landing } from "@/components/customer/landing";
import { SetupError } from "@/components/customer/setup-error";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  try {
    const overview = await getStore().getPublicOverview();
    return <Landing initial={toPublicDTO(overview)} />;
  } catch (error) {
    return (
      <SetupError
        message={error instanceof Error ? error.message : "Database belum siap."}
      />
    );
  }
}
