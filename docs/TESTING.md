# CEPLERK — Testing Guide

Dokumen ini berisi pengujian otomatis dan skenario manual end-to-end. Jalankan dari folder `ceplerck`.

---

## 1. Otomatis

```bash
npm run typecheck
npm test
npm run build
```

### Smoke test HTTP (end-to-end)

Setelah `npm run build`, jalankan server dengan database sementara lalu jalankan skrip dari terminal lain:

```powershell
# terminal 1
$env:DATA_MODE='local'
$env:CEPLERCK_DB_PATH="$env:TEMP\ceplerck-e2e.db"
$env:ADMIN_PASSWORD='e2e-password-123'
$env:CRON_SECRET='e2e-cron-secret'
$env:WHATSAPP_OWNER_NUMBER='6281234567890'
$env:NEXT_PUBLIC_APP_URL='http://localhost:3210'
npm start -- -p 3210

# terminal 2
$env:BASE_URL='http://localhost:3210'
$env:ADMIN_PASSWORD='e2e-password-123'
$env:OWNER_PHONE='6281234567890'
$env:CRON_SECRET='e2e-cron-secret'
npm run test:e2e
```

`scripts/smoke-test.mjs` memeriksa: server siap, overview publik, guard QRIS kosong, login admin, penolakan API tanpa sesi, unggah QRIS, pembuatan order + snapshot, idempotensi, token halaman pembayaran, unggah bukti, endpoint status, approve admin, larangan batal saat lunas, pembatalan customer + kuota kembali, tracking, semua halaman admin, perintah owner WhatsApp lewat pipeline bot asli, cron dengan secret, dan guard saat QRIS dihapus.

Status terakhir: **19/19 check lulus** pada build produksi dengan DB SQLite kosong.

Yang dicakup Vitest:
- `tests/validation.test.ts` — validasi form, normalisasi nomor, batas jumlah, setting, login.
- `tests/format.test.ts` — Rupiah, tanggal Indonesia, masking nomor, helper waktu Jakarta.
- `tests/webhook-signature.test.ts` — HMAC SHA-256 Meta, payload berubah, token kosong/salah.
- `tests/store.test.ts` — idempotensi, snapshot harga/QRIS, reservasi kuota, penolakan kuota penuh, alur bukti → review → lunas, penolakan setelah lunas, transisi status, audit log.

Tes memakai database SQLite sementara di folder temp, bukan `.data/ceplerck.db`.

---

## 2. Persiapan manual

```bash
npm run db:reset
npm run dev
```

- Toko: `http://localhost:3000`
- Admin: `http://localhost:3000/admin/login`
- Login default: `owner@ceplerck.id` / `ceplerck123`

Siapkan:
- 1 gambar QRIS asli/dummy (JPG/PNG/WEBP < 5 MB).
- 1 gambar bukti bayar (screenshot apa saja).
- Nomor WhatsApp berbeda untuk tiap skenario.

> Jangan gunakan data pelanggan asli saat pengujian.

---

## 3. Skenario kritis

### T01 — Landing memakai data database
1. Buka `/`.
2. Periksa harga, jadwal pickup, lokasi, dan sisa kuota.
3. Ubah harga produk di admin, refresh toko.
4. **Harapan:** nilai berubah; tidak ada harga/jadwal hardcoded.

### T02 — QRIS kosong memblokir pesanan
1. Reset DB. Pastikan QRIS kosong.
2. Buka `/order`, isi form valid.
3. **Harapan:** pesanan ditolak dengan pesan QRIS belum tersedia; customer diarahkan menghubungi admin.

### T03 — Unggah QRIS & snapshot
1. Admin → QRIS & Pembayaran → unggah QRIS.
2. Buat pesanan baru.
3. Ganti QRIS dengan gambar lain.
4. Buka halaman pembayaran pesanan lama.
5. **Harapan:** pesanan lama tetap menampilkan QRIS saat pesanan dibuat, bukan QRIS baru.

### T04 — Validasi form pesanan
1. Coba nama 1 karakter, nomor `12345`, jumlah `0`, catatan > 300 karakter.
2. **Harapan:** pesan validasi jelas; request tidak terkirim.

### T05 — Reservasi kuota
1. Sesi kuota 50. Buat pesanan 48 bungkus.
2. Buat pesanan 3 bungkus dengan nomor lain.
3. **Harapan:** pesanan kedua ditolak ("Sisa kuota hanya 2 bungkus").
4. Buat pesanan 2 bungkus.
5. **Harapan:** berhasil; status toko berubah CLOSED/kuota penuh.

### T06 — Minimum order
1. Set minimum order 3 pada sesi.
2. Coba pesan 2 bungkus.
3. **Harapan:** ditolak dengan pesan minimum 3 bungkus.

### T07 — Tutup/buka manual
1. Admin → Pickup & Kuota → Tutup sesi dengan alasan.
2. Coba buat pesanan.
3. **Harapan:** ditolak, alasan tampil di toko.
4. Buka kembali → pesanan bisa dibuat.

### T08 — Anti-submit ganda & idempotensi
1. Kirim form order dua kali cepat (double click/klik ulang).
2. Periksa daftar pesanan admin.
3. **Harapan:** hanya satu pesanan; request kedua mengembalikan pesanan yang sama (`reused`).

### T09 — Token halaman pembayaran
1. Buka `/payment/<nomor>` tanpa `?token=`.
2. Ubah token menjadi acak.
3. **Harapan:** 404/akses ditolak; detail pesanan tidak bocor.

### T10 — Upload bukti & verifikasi
1. Buka halaman pembayaran valid.
2. Unggah file non-gambar (mis. `.txt`), lalu gambar > 5 MB.
3. **Harapan:** ditolak.
4. Unggah gambar valid.
5. **Harapan:** status `PROOF_SUBMITTED` / `PAYMENT_VERIFICATION`; admin melihat antrean verifikasi.
6. Admin setujui.
7. **Harapan:** status `PAID` / `PAYMENT_CONFIRMED`, tombol upload hilang, customer melihat pesanan lunas.

### T11 — Tolak bukti & unggah ulang
1. Setelah bukti diunggah, admin tolak dengan alasan.
2. **Harapan:** customer melihat alasan; status kembali `AWAITING_PAYMENT`/`REJECTED`.
3. Customer unggah bukti baru.
4. **Harapan:** bukti lama berstatus REJECTED, bukti baru PENDING, admin bisa verifikasi lagi.

### T12 — Pembatalan customer mengembalikan kuota
1. Catat sisa kuota.
2. Customer batalkan pesanan dari halaman pembayaran.
3. **Harapan:** status CANCELLED/EXPIRED, kuota bertambah kembali, tidak bisa upload lagi.

### T13 — Kedaluwarsa & follow-up
1. Set `reservationMinutes=5` untuk pengujian, buat pesanan, jangan bayar.
2. Panggil cron:
   ```bash
   curl http://localhost:3000/api/cron/expire
   ```
3. **Harapan:** setelah lewat batas, pesanan CANCELLED/EXPIRED, kuota kembali, pesan follow-up tercatat. Panggilan cron berulang tidak menggandakan follow-up.

### T14 — Tracking publik
1. Buka `/tracking`.
2. Masukkan nomor pesanan + nomor WhatsApp yang berbeda.
3. **Harapan:** tidak ditemukan.
4. Masukkan nomor yang benar.
5. **Harapan:** detail status tampil; nomor telepon termasking; data pesanan lain tidak terlihat.

### T15 — Login admin & proteksi halaman
1. Akses `/admin` tanpa login.
2. **Harapan:** redirect ke `/admin/login`.
3. Coba password salah 6×.
4. **Harapan:** rate limit aktif, pesan jelas.
5. Login benar → dashboard.
6. Logout → `/admin` kembali terkunci.

### T16 — Pencarian & filter pesanan
1. Admin → Pesanan.
2. Cari nomor/nama/nomor WA.
3. Filter `UNDER_REVIEW`, `PAID`, `CANCELLED`, tanggal, sesi.
4. **Harapan:** hasil sesuai; kombinasi filter tidak error; empty state muncul bila kosong.

### T17 — Aksi admin & audit log
1. Verifikasi, tolak, proses, siap diambil, selesai, batalkan pesanan.
2. Ubah produk, QRIS, jadwal pickup, pengaturan.
3. Buka Activity log.
4. **Harapan:** setiap aksi tercatat dengan aktor, waktu, dan deskripsi. Transisi status ilegal ditolak.

### T18 — Snapshot harga
1. Buat pesanan Rp15.000 × 2.
2. Ubah harga produk menjadi Rp20.000.
3. Buka pesanan lama dan buat pesanan baru.
4. **Harapan:** pesanan lama tetap Rp30.000; pesanan baru memakai harga baru.

### T19 — Notifikasi WhatsApp (simulasi)
1. Buat pesanan.
2. Buka Admin → WhatsApp.
3. **Harapan:** log OUTBOUND "order created" tercatat sebagai `simulated` bila Cloud API belum dikonfigurasi.
4. Unggah bukti → log bukti tercatat.
5. Setujui → log pembayaran lunas tercatat.

### T20 — Bot owner
Di Admin → WhatsApp, kirim sebagai nomor owner (`inbound`):
1. `/help` → daftar perintah.
2. `/summary` → ringkasan sesi dan pendapatan.
3. `/quota 20` → balasan konfirmasi; `/cancel` → batal.
4. `/quota 20` lalu `/confirm` → kuota berubah.
5. `/qris` lalu `/cancel` → batal tanpa mengubah QRIS.
6. `/open` atau `/close` tanpa `/confirm` → tidak ada perubahan.
7. Kirim perintah dari nomor non-owner.
8. **Harapan:** perintah owner ditolak untuk non-owner; semua perubahan butuh konfirmasi.

### T21 — Webhook & idempotensi
1. Kirim payload webhook yang sama dua kali (dengan signature valid) ke `/api/webhooks/whatsapp`.
2. **Harapan:** pesan kedua tidak diproses ulang (idempotent), response tetap `200`.
3. Kirim signature salah.
4. **Harapan:** `401`.
5. Di produksi tanpa `WHATSAPP_APP_SECRET`.
6. **Harapan:** `503`.

### T22 — Realtime / polling
1. Buka toko di dua tab.
2. Ubah kuota/harga di admin.
3. **Harapan:** tab toko memperbarui dalam ±12 detik (polling) atau segera bila Supabase Realtime aktif.
4. Matikan jaringan sebentar.
5. **Harapan:** UI tetap menampilkan data terakhir dan menandai data stale, tidak crash.

### T23 — QRIS dihapus
1. Hapus QRIS dari admin.
2. Coba buat pesanan baru.
3. **Harapan:** ditolak; pesanan lama tetap bisa dibuka dengan snapshot QRIS masing-masing.

### T24 — Mobile & aksesibilitas dasar
1. Uji lebar 360–430 px: landing, form order, pembayaran, tracking, admin.
2. **Harapan:** tidak ada horizontal scroll, tombol mudah ditekan, dialog bisa ditutup, kontras teks cukup.
3. Navigasi keyboard pada form dan dialog.

### T25 — Keamanan input
1. Isi nama/catatan dengan `<script>alert(1)</script>`.
2. Cari dengan karakter `%`, `_`, `'`.
3. **Harapan:** teks ditampilkan sebagai teks (React escaping), query tetap aman (parameterized), tidak ada error 500.

---

## 4. Yang tidak bisa diverifikasi tanpa kredensial

- Pengiriman nyata ke WhatsApp Cloud API (template, tombol interaktif, status delivery).
- Login Supabase Auth, RLS, Storage, dan Realtime pada project nyata.
- Callback pembayaran QRIS dinamis (sistem ini memakai QRIS statis + verifikasi manual).
- Deployment Vercel dan domain produksi.

Untuk item di atas, gunakan mode simulasi/lokal dan verifikasi konfigurasi sebelum go-live.
