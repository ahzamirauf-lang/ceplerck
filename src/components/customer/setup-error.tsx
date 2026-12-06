import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { FormCard, FormContainer, FormPage } from "@/components/customer/form-ui";

export function SetupError({ message }: { message: string }) {
  return (
    <FormPage>
      <header className="border-b border-[#DADCE0] bg-white">
        <div className="mx-auto flex h-14 w-full max-w-[720px] items-center justify-between px-4">
          <Logo size="sm" />
          <Link href="/admin" className="text-[13px] text-[#5F6368] hover:text-brand">
            Admin
          </Link>
        </div>
      </header>
      <FormContainer className="py-8 sm:py-12">
        <FormCard>
          <div className="p-5 sm:p-8">
            <h1 className="text-[26px] font-normal leading-snug text-[#202124] sm:text-[30px]">
              GEPRRREK belum bisa memuat data
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5F6368]">
              Aplikasi berjalan, tetapi koneksi database belum siap. Ini biasanya terjadi saat setup
              pertama.
            </p>
            <p className="mt-4 rounded border border-[#FAD2CF] bg-[#FCE8E6] p-3 text-xs leading-relaxed text-[#C5221F]">
              {message}
            </p>
            <ol className="mt-5 list-decimal space-y-2 pl-5 text-[13px] leading-relaxed text-[#5F6368]">
              <li>
                Mode lokal aktif otomatis. Pastikan folder <code className="rounded bg-[#F1F3F4] px-1">.data</code>{" "}
                dapat ditulis.
              </li>
              <li>
                Untuk Supabase, isi <code className="rounded bg-[#F1F3F4] px-1">NEXT_PUBLIC_SUPABASE_URL</code>,
                anon key, dan service role key di <code className="rounded bg-[#F1F3F4] px-1">.env.local</code>.
              </li>
              <li>
                Jalankan migrasi <code className="rounded bg-[#F1F3F4] px-1">supabase/migrations/0001_init.sql</code>.
              </li>
              <li>Restart dev server setelah mengubah environment.</li>
            </ol>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button asChild className="h-10 rounded px-5 text-sm shadow-none">
                <Link href="/">Coba lagi</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-10 rounded px-5 text-sm shadow-none"
              >
                <Link href="/admin/login">Buka admin</Link>
              </Button>
            </div>
            <p className="mt-4 text-[11px] text-[#5F6368]">Dokumentasi lengkap ada di README.md.</p>
          </div>
        </FormCard>
      </FormContainer>
    </FormPage>
  );
}
