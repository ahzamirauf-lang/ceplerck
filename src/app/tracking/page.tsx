import { SiteHeader, SiteFooter } from "@/components/customer/site-header";
import { TrackingLookup } from "@/components/customer/tracking-lookup";
import { FormCard, FormContainer, FormPage } from "@/components/customer/form-ui";

export const metadata = { title: "Lacak Pesanan" };

export default function TrackingPage() {
  return (
    <FormPage>
      <SiteHeader backHref="/" backLabel="Beranda" />
      <FormContainer className="py-8 sm:py-12">
        <FormCard>
          <div className="p-5 sm:p-8">
            <h1 className="text-[26px] font-normal leading-snug text-[#202124] sm:text-[30px]">
              Lacak Pesanan
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5F6368]">
              Masukkan nomor pesanan dan nomor WhatsApp yang dipakai saat memesan untuk melihat status
              pembayaran dan jadwal pickup.
            </p>
            <div className="mt-6">
              <TrackingLookup />
            </div>
          </div>
        </FormCard>
        <p className="mt-4 text-center text-[11px] leading-relaxed text-[#5F6368]">
          Demi keamanan, detail pesanan hanya terbuka jika nomor pesanan dan nomor WhatsApp cocok.
        </p>
      </FormContainer>
      <SiteFooter />
    </FormPage>
  );
}
