const SIGNATURES: Array<{ mime: string; bytes: number[]; offset?: number }> = [
  { mime: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
];

export function sniffImageMime(buffer: Buffer): string | null {
  for (const sig of SIGNATURES) {
    if (sig.bytes.every((byte, i) => buffer[i] === byte)) return sig.mime;
  }
  if (
    buffer.length > 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export function validateImageUpload(
  file: File,
  buffer: Buffer,
  maxSizeMb = 5
): { ok: true; mime: string; extension: string } | { ok: false; error: string } {
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) {
    return { ok: false, error: "Format file harus JPG, JPEG, PNG, atau WEBP." };
  }
  if (buffer.byteLength > maxSizeMb * 1024 * 1024) {
    return { ok: false, error: `Ukuran file maksimal ${maxSizeMb} MB.` };
  }
  const sniffed = sniffImageMime(buffer);
  if (!sniffed || sniffed !== file.type) {
    return { ok: false, error: "Isi file tidak cocok dengan format gambar yang diizinkan." };
  }
  const extension = sniffed === "image/jpeg" ? "jpg" : sniffed.split("/")[1];
  return { ok: true, mime: sniffed, extension };
}
