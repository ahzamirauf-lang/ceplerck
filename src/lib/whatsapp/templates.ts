// Customer-facing WhatsApp messages that the owner can edit from Admin -> Pesan Bot.
// Stored in app_settings as `msg_<key>`. An empty value means "use the default".

export const MESSAGE_KEYS = [
  "order_created",
  "proof_received",
  "payment_confirmed",
  "payment_rejected",
  "order_cancelled",
  "status_preparing",
  "status_ready",
  "status_completed",
  "pickup_reminder",
  "payment_followup",
] as const;

export type MessageKey = (typeof MESSAGE_KEYS)[number];

export const MESSAGE_LABELS: Record<MessageKey, { title: string; when: string }> = {
  order_created: { title: "Pesanan dibuat", when: "Saat customer selesai membuat pesanan." },
  proof_received: { title: "Bukti bayar diterima", when: "Saat customer mengirim bukti pembayaran." },
  payment_confirmed: { title: "Pesanan dikonfirmasi", when: "Saat admin konfirmasi. Pesanan langsung masuk dapur." },
  payment_rejected: { title: "Pembayaran ditolak", when: "Saat admin menolak bukti bayar. Tombol pilihan ikut terkirim." },
  order_cancelled: { title: "Pesanan dibatalkan", when: "Saat pesanan dibatalkan." },
  status_preparing: { title: "Sedang di dapur", when: "Saat admin memindah status ke dapur secara manual." },
  status_ready: { title: "Siap diambil", when: "Saat admin menandai pesanan siap diambil." },
  status_completed: { title: "Selesai diambil", when: "Saat admin menandai pesanan selesai." },
  pickup_reminder: { title: "Pengingat ambil pesanan", when: "Setiap hari jam 07.00 WIB, untuk pesanan yang diambil hari itu." },
  payment_followup: { title: "Pengingat pembayaran", when: "Saat pesanan belum dibayar lewat batas waktu. Tombol pilihan ikut terkirim." },
};

export const MESSAGE_PLACEHOLDERS: Array<{ key: string; label: string }> = [
  { key: "nama", label: "Nama customer" },
  { key: "order", label: "Nomor pesanan" },
  { key: "jurusan", label: "Jurusan" },
  { key: "jumlah", label: "Jumlah bungkus" },
  { key: "total", label: "Total harga" },
  { key: "status", label: "Status pesanan" },
  { key: "tanggal", label: "Tanggal ambil" },
  { key: "waktu", label: "Jam ambil" },
  { key: "lokasi", label: "Lokasi ambil" },
  { key: "link", label: "Link cek status" },
  { key: "alasan", label: "Alasan (tolak/batal)" },
  { key: "catatan", label: "Catatan pembatalan" },
];

export const DEFAULT_MESSAGES: Record<MessageKey, string> = {
  order_created:
    "Halo, {nama}!\n\nTerima kasih sudah memesan di GEPRRREK!\n\nBerikut detail pesanan kamu:\n\nOrder ID: #{order}\nNama: {nama}\nJurusan: {jurusan}\nJumlah: {jumlah} bungkus\nTotal: {total}\nStatus pembayaran: Menunggu pembayaran.\n\nPengambilan:\n{tanggal}\n{waktu}\n{lokasi}\n\nSilakan selesaikan pembayaran menggunakan QRIS yang tersedia di website.\n\nCek status pesanan: {link}\n\nTerima kasih!",
  proof_received:
    "Terima kasih, {nama}!\n\nBukti pembayaran untuk pesanan #{order} sudah kami terima.\n\nTotal: {total}\n\nMohon tunggu verifikasi dari admin GEPRRREK. Kami akan mengabari lewat WhatsApp setelah pembayaran diperiksa.",
  payment_confirmed:
    "Pesanan kamu sudah dikonfirmasi!\n\nPesanan: #{order}\nJumlah: {jumlah} bungkus\nTotal: {total}\nStatus: {status}.\n\nPesanan kamu sedang diproses di dapur GEPRRREK.\n\nJangan lupa ambil pesanan sesuai jadwal berikut:\n\nTanggal: {tanggal}\nWaktu: {waktu}\nLokasi: {lokasi}\n\nTerima kasih sudah memesan di GEPRRREK!\n\nLihat status: {link}",
  payment_rejected:
    "Halo {nama}!\n\nPembayaran untuk pesanan #{order} belum berhasil diverifikasi.\n\nAlasan: {alasan}\n\nSilakan pilih tindakan berikut:",
  order_cancelled:
    "Halo {nama},\n\nPesanan #{order} telah dibatalkan.\n\nTotal: {total}\nAlasan: {alasan}\n\n{catatan}\n\nTerima kasih.",
  status_preparing:
    "Halo {nama}!\n\nPesanan #{order} sedang disiapkan oleh dapur GEPRRREK.\n\nStatus: {status}\n\nDetail: {link}",
  status_ready:
    "Halo {nama}!\n\nPesanan #{order} sudah SIAP DIAMBIL!\n\nWaktu: {waktu}\nLokasi: {lokasi}\n\nTunjukkan nomor pesanan kepada tim GEPRRREK.\n\nDetail: {link}",
  status_completed:
    "Halo {nama}!\n\nPesanan #{order} sudah selesai diambil.\n\nTerima kasih sudah memesan di GEPRRREK. Selamat menikmati!\n\nDetail: {link}",
  pickup_reminder:
    "Selamat pagi, {nama}!\n\nJangan lupa ambil pesanan GEPRRREK kamu hari ini.\n\nPesanan: #{order}\nJumlah: {jumlah} bungkus\nWaktu: {waktu}\nLokasi: {lokasi}\n\nTunjukkan nomor pesanan saat mengambil.\n\nDetail: {link}",
  payment_followup:
    "Halo {nama}!\n\nPembayaran pesanan kamu belum kami terima atau belum berhasil diverifikasi.\n\nPesanan: #{order}\nTotal: {total}\n\nSilakan pilih tindakan berikut:",
};

export const MESSAGE_MAX_LENGTH = 2000;

export function resolveTemplates(stored: Map<string, string>): Record<MessageKey, string> {
  const resolved = {} as Record<MessageKey, string>;
  for (const key of MESSAGE_KEYS) {
    const custom = stored.get(settingKeyFor(key))?.trim();
    resolved[key] = custom || DEFAULT_MESSAGES[key];
  }
  return resolved;
}

export function settingKeyFor(key: MessageKey): string {
  return `msg_${key}`;
}

export function enabledKeyFor(key: MessageKey): string {
  return `msg_${key}_enabled`;
}

/** A message is ON unless its flag is explicitly "0"/"false". Unknown = ON. */
export function resolveEnabled(stored: Map<string, string>): Record<MessageKey, boolean> {
  const resolved = {} as Record<MessageKey, boolean>;
  for (const key of MESSAGE_KEYS) {
    const raw = stored.get(enabledKeyFor(key));
    resolved[key] = raw === undefined ? true : raw !== "0" && raw.toLowerCase() !== "false";
  }
  return resolved;
}

export interface MessageConfig {
  templates: Record<MessageKey, string>;
  enabled: Record<MessageKey, boolean>;
}

export function resolveConfig(stored: Map<string, string>): MessageConfig {
  return { templates: resolveTemplates(stored), enabled: resolveEnabled(stored) };
}

export function isMessageKey(value: string): value is MessageKey {
  return (MESSAGE_KEYS as readonly string[]).includes(value);
}

/** Replace {placeholders}; unknown ones stay as typed so the owner can spot typos. */
export function renderMessage(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? vars[name] : match
  );
}
