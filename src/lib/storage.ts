import { randomUUID } from "node:crypto";
import path from "node:path";
import fs from "node:fs/promises";
import { getDataMode } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/server";
import { validateImageUpload } from "@/lib/security/uploads";

const BUCKET = "ceplerck-assets";

export interface StoredFile {
  url: string;
  path: string;
}

export async function storeImageBuffer(
  buffer: Buffer,
  mime: string,
  extension: string,
  folder: string
): Promise<StoredFile> {
  const filename = `${folder.replace(/^\/+|\/+$/g, "")}/${Date.now()}-${randomUUID()}.${extension}`;
  if (getDataMode() === "supabase") {
    const supabase = createServiceClient();
    const { error } = await supabase.storage.from(BUCKET).upload(filename, buffer, {
      contentType: mime,
      upsert: false,
    });
    if (error) throw new Error(`Gagal mengunggah ke Supabase Storage: ${error.message}`);
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(filename);
    return { url: data.publicUrl, path: filename };
  }

  const target = path.join(process.cwd(), "public", "uploads", filename);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, buffer);
  return { url: `/uploads/${filename}`, path: filename };
}

export async function saveImageFile(file: File, folder: string, maxSizeMb = 5): Promise<StoredFile> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const check = validateImageUpload(file, buffer, maxSizeMb);
  if (!check.ok) throw new Error(check.error);
  return storeImageBuffer(buffer, check.mime, check.extension, folder);
}

export async function downloadAndStoreImage(
  buffer: Buffer,
  mime: string,
  folder: string
): Promise<StoredFile> {
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(mime)) throw new Error("Format gambar WhatsApp tidak didukung.");
  const extension = mime === "image/jpeg" ? "jpg" : mime.split("/")[1];
  if (buffer.byteLength > 5 * 1024 * 1024) throw new Error("Ukuran gambar maksimal 5 MB.");
  return storeImageBuffer(buffer, mime, extension, folder);
}
