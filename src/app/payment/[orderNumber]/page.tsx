import Link from "next/link";
import { getStore } from "@/lib/store";
import { firstOwnerNumber } from "@/lib/contact";
import { getWhatsAppBotNumber } from "@/lib/env";
import { PaymentClient } from "@/components/customer/payment-client";
import { SiteHeader, SiteFooter } from "@/components/customer/site-header";
import { FormCard, FormContainer, FormPage } from "@/components/customer/form-ui";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pembayaran Pesanan" };

export default async function PaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { orderNumber } = await params;
  const { token } = await searchParams;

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
                Link pembayaran tidak valid
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#5F6368]">
                Token pembayaran tidak cocok, sudah kedaluwarsa, atau link disalin tidak lengkap.
                Buka halaman lacak pesanan untuk mencari pesananmu.
              </p>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                <Button asChild className="h-11 rounded px-6 text-sm shadow-none">
                  <Link href="/tracking">Lacak pesanan</Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-11 rounded px-6 text-sm shadow-none"
                >
                  <Link href="/">Beranda</Link>
                </Button>
              </div>
            </div>
          </FormCard>
        </FormContainer>
        <SiteFooter />
      </FormPage>
    );
  }

  const contact = await firstOwnerNumber();
  const botNumber = getWhatsAppBotNumber() || null;
  return (
    <FormPage>
      <SiteHeader backHref="/" backLabel="Beranda" />
      <PaymentClient
        order={order}
        token={token!}
        contactPhone={contact}
        botWhatsappNumber={botNumber}
      />
      <SiteFooter />
    </FormPage>
  );
}
