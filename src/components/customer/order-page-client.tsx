"use client";

import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/customer/site-header";
import { OrderWizard } from "@/components/customer/order-wizard";
import { FormCard, FormContainer, FormPage } from "@/components/customer/form-ui";
import { closedMessage } from "@/components/customer/pickup";
import { useLiveOverview } from "@/components/customer/use-live-overview";
import { Button } from "@/components/ui/button";
import type { PublicOverviewDTO } from "@/lib/public";

export function OrderPageClient({
  initial,
  botNumber,
}: {
  initial: PublicOverviewDTO;
  botNumber: string | null;
}) {
  const { data } = useLiveOverview(initial);
  const { product, stats } = data;
  const canOrder = stats.isOpen && product.isActive && data.paymentAvailable;

  return (
    <FormPage>
      <SiteHeader backHref="/" backLabel="Beranda" />
      <FormContainer className="py-8 sm:py-10">
        {canOrder ? (
          <OrderWizard data={data} botNumber={botNumber} />
        ) : (
          <FormCard>
            <div className="p-6 sm:p-9">
              <h1 className="text-[26px] font-normal leading-snug sm:text-[30px]">
                Pesanan belum bisa dibuat
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#5F6368]">
                {!data.paymentAvailable
                  ? closedMessage("PAYMENT_UNAVAILABLE")
                  : closedMessage(stats.closedReason)}
              </p>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                <Button
                  asChild
                  className="h-11 rounded px-6 text-sm shadow-none"
                >
                  <Link href="/">Kembali ke beranda</Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-11 rounded px-6 text-sm shadow-none"
                >
                  <Link href="/tracking">Lacak pesanan</Link>
                </Button>
              </div>
            </div>
          </FormCard>
        )}
      </FormContainer>
      <SiteFooter />
    </FormPage>
  );
}
