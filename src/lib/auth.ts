import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStore } from "@/lib/store";
import { getDataMode } from "@/lib/env";
import { createServerAuthClient } from "@/lib/supabase/server";
import { ADMIN_COOKIE, createSessionToken, verifySessionToken } from "@/lib/security/session";
import { verifyPassword } from "@/lib/security/password";
import type { AdminUser } from "@/types";

export const SESSION_MAX_AGE = 60 * 60 * 12;

export async function getCurrentAdmin(): Promise<AdminUser | null> {
  if (getDataMode() === "supabase") {
    const supabase = await createServerAuthClient();
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) return null;
    return getStore().getAdminByAuthId(user.id);
  }

  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const admin = await getStore().getAdminByEmail(payload.email);
  return admin ? { id: admin.id, authUserId: admin.authUserId, email: admin.email, name: admin.name, role: admin.role } : null;
}

export async function requireAdmin(): Promise<AdminUser> {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

export async function loginAdmin(email: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (getDataMode() === "supabase") {
    const supabase = await createServerAuthClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      return { ok: false, error: "Email atau kata sandi salah." };
    }
    let admin = await getStore().getAdminByAuthId(data.user.id);
    if (!admin) {
      const byEmail = await getStore().getAdminByEmail(data.user.email ?? email);
      if (byEmail) {
        await getStore().linkAdminAuthUser(byEmail.email, data.user.id);
        admin = await getStore().getAdminByAuthId(data.user.id);
      }
    }
    if (!admin) {
      await supabase.auth.signOut();
      return {
        ok: false,
        error: "Akun ini belum terdaftar sebagai admin GEPRRREK. Hubungi owner untuk menambahkan email kamu ke tabel admin_users.",
      };
    }
    return { ok: true };
  }

  const admin = await getStore().getAdminByEmail(email);
  if (!admin || !admin.passwordHash || !verifyPassword(password, admin.passwordHash)) {
    return { ok: false, error: "Email atau kata sandi salah." };
  }
  const token = createSessionToken({
    sub: admin.id,
    email: admin.email,
    name: admin.name,
    role: admin.role,
  });
  const store = await cookies();
  store.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  await getStore().logActivity(admin.id, admin.name, "admin.login", "Admin masuk ke dashboard (mode lokal).");
  return { ok: true };
}

export async function logoutAdmin(): Promise<void> {
  if (getDataMode() === "supabase") {
    const supabase = await createServerAuthClient();
    await supabase.auth.signOut();
  }
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}

export function canManage(admin: AdminUser): boolean {
  return admin.role === "owner" || admin.role === "admin";
}

export function actorOf(admin: AdminUser) {
  return { id: admin.id, label: admin.name };
}
