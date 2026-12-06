import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentAdmin } from "@/lib/auth";
import { AdminLoginForm } from "@/components/admin/login-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin Login" };

export default async function AdminLoginPage() {
  const admin = await getCurrentAdmin().catch(() => null);
  if (admin) redirect("/admin");

  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#FAF9FF]" />}>
      <AdminLoginForm />
    </Suspense>
  );
}
