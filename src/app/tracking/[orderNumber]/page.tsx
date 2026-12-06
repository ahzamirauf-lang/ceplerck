import Link from "next/link";
import { getStore } from "@/lib/store";
import { firstOwnerNumber } from "@/lib/contact";
import { TrackingClient } from "@/components/customer/tracking-client";
import { SiteHeader, SiteFooter } from "@/components/customer/site-header";
import { TrackingLookup } from "@/components/customer/tracking-lookup";
import { FormCard, FormContainer, FormPage } from "@/components/customer/form-ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Status Pesanan" };

export default async function TrackingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ token?: string; confirmed?: string }>;
}) {
  const { orderNumber } = await params;
  const { token, confirmed } = await searchParams;
  const store = getStore();
  void store.expireReservations().catch(() => 0);
  const order = token ? await store.getOrderByNumber(orderNumber, token) : null;

  if (!order) {
    return (
      <FormPage>
        <SiteHeader backHref="/" backLabel="Beranda" />
        <FormContainer className="py-8 sm:py-12">
          <FormCard>
            <div className="p-5 sm:p-8">
              <h1 className="text-[26px] font-normal leading-snug text-[#202124] sm:text-[30px]">
                Link tracking tidak valid
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#5F6368]">
                Token tidak cocok atau link tidak lengkap. Cari pesananmu dengan nomor pesanan dan
                nomor WhatsApp yang dipakai saat memesan.
              </p>
              <div className="mt-6 border-t border-[#E8EAED] pt-6">
                <TrackingLookup />
              </div>
              <Link
                href="/"
                className="mt-6 inline-block text-xs font-medium text-brand underline-offset-4 hover:underline"
              >
                ← Kembali ke beranda
              </Link>
            </div>
          </FormCard>
        </FormContainer>
        <SiteFooter />
      </FormPage>
    );
  }

  const contact = await firstOwnerNumber();
  return (
    <FormPage>
      <SiteHeader backHref="/" backLabel="Beranda" />
      <TrackingClient
        initial={order}
        token={token!}
        contactPhone={contact}
        justConfirmed={confirmed === "1"}
      />
      <SiteFooter />
    </FormPage>
  );
}
