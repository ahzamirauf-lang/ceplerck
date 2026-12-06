# CEPLERK — Ayam Geprek Online Ordering

Sistem pemesanan Ayam Geprek CEPLERK: website customer, dashboard admin, pembayaran QRIS manual dengan verifikasi bukti, kontrol kuota pickup, notifikasi WhatsApp Cloud API, dan audit log.

Dibangun dengan **Next.js 15 App Router + TypeScript + Tailwind CSS**, Supabase (Postgres/Auth/Storage/Realtime), dan Meta WhatsApp Cloud API. Untuk pengembangan tanpa setup eksternal, aplikasi bisa berjalan penuh di atas **SQLite lokal** (`node:sqlite`).

---

## 1. Fitur

### Customer
- Landing page dengan harga, jadwal pickup, sisa kuota, dan status buka/tutup real-time.
- Form pemesanan 2 langkah (data → review) dengan validasi Zod dan anti-submit ganda.
- Halaman pembayaran bertoken: QRIS snapshot, instruksi, hitung mundur, upload bukti, ganti bukti, dan pembatalan.
- Tracking publik lewat nomor pesanan + nomor WhatsApp, serta halaman tracking bertoken.
- Status pesanan otomatis diperbarui (polling + Supabase Realtime bila aktif).

### Admin (`/admin`)
- Login aman (cookie HMAC lokal atau Supabase Auth), rate limit, dan role `owner/admin/staff`.
- Dashboard statistik sesi aktif, pendapatan, pesanan menunggu verifikasi, dan antrean.
- Daftar pesanan dengan pencarian, filter status pembayaran/pesanan, detail, aksi verifikasi/tolak/proses/selesai/batal.
- Produk: nama, deskripsi, harga, foto, aktif/nonaktif.
- QRIS: unggah/ganti/hapus gambar + instruksi pembayaran.
- Pickup & kuota: buat/edit sesi, aktifkan sesi, buka/tutup manual, pantau kuota.
- Pengaturan: batas waktu pembayaran, jeda follow-up, minimum order, prefix nomor, nomor owner, ukuran bukti, notifikasi WhatsApp.
- WhatsApp console: status konfigurasi, log masuk/keluar, simulator perintah owner.
- Activity log dengan pencarian dan filter kategori.

### WhatsApp bot
- Notifikasi otomatis: pesanan baru, bukti diunggah, pembayaran dikonfirmasi/ditolak, status berubah, pembatalan, follow-up.
- Tombol owner untuk konfirmasi/tolak pembayaran.
- Perintah owner: `/help`, `/summary`, `/orders`, `/price`, `/quota`, `/open`, `/close`, `/qris`, `/pickup`.
- Alur konfirmasi dua langkah (`/confirm` / `/cancel`), termasuk pembatalan unggah QRIS.
- Webhook idempotent, verifikasi token, dan HMAC signature (`x-hub-signature-256`).

### Keamanan & data
- Kuota direservasi dalam transaksi database (`BEGIN IMMEDIATE` / RPC `for update`).
- Snapshot harga, QRIS, dan instruksi pembayaran disimpan per pesanan.
- QRIS kosong/placeholder memblokir pembuatan pesanan baru.
- RLS Supabase, service-role hanya di server, token tracking acak, upload disniff dari magic bytes.
- Rate limit untuk order, lookup, upload, cancel, login, dan simulator.
- Audit trail untuk perubahan admin dan aksi pembayaran.
- Cron kedaluwarsa + follow-up pembayaran.

---

## 2. Mulai cepat (mode lokal, tanpa Supabase)

Prasyarat: **Node.js 22.5+** (disarankan 24.x karena memakai `node:sqlite`).

```bash
cd ceplerck
npm install
cp .env.example .env.local
npm run dev
```

Buka:

- Toko: <http://localhost:3000>
- Admin: <http://localhost:3000/admin/login>
- Login default: `owner@ceplerck.id` / `ceplerck123` (ubah lewat `ADMIN_EMAIL` / `ADMIN_PASSWORD` sebelum deploy).

Database lokal dibuat otomatis di `.data/ceplerck.db` dan di-seed dengan:
- 1 produk contoh (harga Rp15.000),
- 1 sesi pickup besok 09:00–09:30 di BINUS University Bandung Lantai 5, kuota 50,
- QRIS **kosong**.

> Karena QRIS sengaja kosong, pesanan baru ditolak sampai kamu mengunggah QRIS asli di **Admin → QRIS & Pembayaran**. Ini mencegah pembayaran ke QRIS yang salah.

Reset database lokal:

```bash
npm run db:reset
```

---

## 3. Environment

Salin `.env.example` ke `.env.local`. Ringkasan:

| Variable | Wajib | Keterangan |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | ya | URL publik, dipakai untuk link pembayaran/tracking/WhatsApp. |
| `DATA_MODE` | tidak | `auto` (default), `local`, atau `supabase`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | lokal | Admin awal saat seed database lokal. |
| `AUTH_SECRET` | produksi | Penanda tangan cookie admin (min. 32 karakter acak). |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase | URL project. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase | Anon key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase | Hanya server; jangan pernah diekspos ke client. |
| `WHATSAPP_ACCESS_TOKEN` | opsional | Token Graph API. |
| `WHATSAPP_PHONE_NUMBER_ID` | opsional | ID nomor pengirim. |
| `WHATSAPP_VERIFY_TOKEN` | opsional | Dicocokkan saat verifikasi webhook Meta. |
| `WHATSAPP_APP_SECRET` | produksi WA | Wajib untuk validasi signature webhook. |
| `WHATSAPP_OWNER_NUMBER` | opsional | Nomor owner, pisahkan koma. |
| `CRON_SECRET` | produksi | Bearer token untuk `/api/cron/expire`. |

`DATA_MODE=auto` memilih Supabase bila ketiga key Supabase terisi; jika tidak, memakai SQLite lokal.

---

## 4. Setup Supabase

1. Buat project Supabase.
2. Jalankan migrasi `supabase/migrations/0001_init.sql`:
   - **SQL Editor**: tempel seluruh isi file lalu Run, atau
   - **Supabase CLI**: `supabase link --project-ref <ref>` lalu `supabase db push`.
3. Isi environment Supabase di `.env.local`/Vercel, set `DATA_MODE=supabase`.
4. Buat user Auth untuk owner (Authentication → Users → Add user).
5. Daftarkan/link email owner ke tabel `admin_users`:
   ```sql
   insert into public.admin_users (email, name, role)
   values ('owner@ceplerck.id', 'Owner CEPLERK', 'owner')
   on conflict (email) do update set name = excluded.name, role = excluded.role;
   ```
   Saat login pertama, `auth_user_id` akan di-link otomatis berdasarkan email.
6. Migrasi sudah membuat bucket publik `ceplerck-assets`, policy storage, dan publication Realtime untuk `orders`, `order_sessions`, `products`, `payment_config`.
7. Upload QRIS asli dari Admin → QRIS & Pembayaran.

Catatan:
- Pesanan dan pembayaran **tidak** diekspos lewat RLS publik; customer memakai API server dengan token.
- `SUPABASE_SERVICE_ROLE_KEY` hanya boleh ada di server/Vercel env, bukan `NEXT_PUBLIC_*`.

---

## 5. Setup WhatsApp Cloud API

1. Buat Meta App → WhatsApp → dapatkan **Phone number ID** dan **permanent access token**.
2. Isi `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_OWNER_NUMBER`.
3. Di Meta → WhatsApp → Configuration, set callback URL:
   ```
   https://<domain-kamu>/api/webhooks/whatsapp
   ```
   dan verify token yang sama.
4. Subscribe ke field `messages` (dan `message_status` bila ingin update delivery).
5. Owner mengirim `/help` dari nomor yang terdaftar untuk mulai memakai bot.

Tanpa kredensial WhatsApp:
- Aplikasi tetap berfungsi.
- Semua pesan dicatat sebagai `simulated` dan bisa diuji dari **Admin → WhatsApp**.
- Di produksi, webhook Cloud API menolak request tanpa `WHATSAPP_APP_SECRET` (503).
- Pada `WHATSAPP_TRANSPORT=baileys`, webhook memakai header `x-bridge-secret`,
  bukan signature HMAC Meta.

Perintah owner:

```
/summary   ringkasan sesi aktif
/orders    8 pesanan terbaru
/price 15000
/quota 100
/open
/close
/qris      unggah gambar QRIS baru (kirim foto)
/pickup    ubah tanggal/jam/lokasi/lantai
/help
```

Perubahan penting meminta `/confirm`; batalkan dengan `/cancel`.

### Alternatif: WhatsApp Web bridge (Baileys, tidak resmi)

Kalau tidak ingin memakai Meta Cloud API, tersedia bridge WhatsApp Web di
`wa-bridge/`. Nomor biasa di-scan lewat QR, lalu pesan diteruskan ke webhook
CEPLERK.

Dari root project (dependency sudah terpasang, `.env` bridge sudah dibuat):

```bash
npm run wa:bridge
```

Untuk instalasi baru:

```bash
cd wa-bridge
npm install
copy .env.example .env      # isi BRIDGE_SECRET
npm start
```

Lalu di `.env.local` root:

```env
WHATSAPP_TRANSPORT=baileys
WHATSAPP_BRIDGE_URL=http://127.0.0.1:3001
WHATSAPP_BRIDGE_SECRET=...   # sama dengan BRIDGE_SECRET
WHATSAPP_OWNER_NUMBER=628...
```

Buka `http://127.0.0.1:3001/qr` → scan dari WhatsApp → Perangkat Tertaut.
Detail lengkap: [`wa-bridge/README.md`](wa-bridge/README.md).

> Bridge ini tidak resmi dan berisiko nomor diblokir. Untuk produksi serius,
> gunakan Meta Cloud API atau BSP resmi.

---

## 6. Cron

Endpoint `/api/cron/expire` dijalankan setiap 10 menit:

- melepas kuota pesanan yang kedaluwarsa,
- mengirim follow-up pembayaran,
- memperbarui status sesi.

Penjadwal per platform:

- **Netlify** → `netlify/functions/cron-expire.mjs` (scheduled function).
- **Vercel** → `vercel.json`.
- **Manual** → panggil endpoint dengan secret.

Di produksi set `CRON_SECRET`; endpoint menerima `Authorization: Bearer <CRON_SECRET>`. Di lokal tanpa secret, endpoint hanya aktif saat `NODE_ENV !== production`.

Manual test:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/expire
```

---

## 7. Skrip

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Development server. |
| `npm run build` | Build produksi. |
| `npm start` | Jalankan hasil build. |
| `npm run typecheck` | TypeScript tanpa emit. |
| `npm test` | Vitest (validasi, format, signature, siklus pesanan/kuota). |
| `npm run test:e2e` | Smoke test HTTP ke server yang sedang berjalan (lihat `docs/TESTING.md`). |
| `npm run db:reset` | Hapus & seed ulang SQLite lokal. |

Smoke test cepat terhadap build produksi:

```bash
npm run build
# terminal 1 — pakai database sementara agar data asli aman
CEPLERCK_DB_PATH=/tmp/ceplerck-e2e.db ADMIN_PASSWORD=e2e-password-123 \
  CRON_SECRET=e2e-cron-secret npm start -- -p 3210
# terminal 2
BASE_URL=http://localhost:3210 ADMIN_PASSWORD=e2e-password-123 \
  OWNER_PHONE=6281234567890 CRON_SECRET=e2e-cron-secret npm run test:e2e
```

Hasil terverifikasi di environment pengembangan: **19/19 check lulus** (guard QRIS, login, unggah QRIS, order + idempotensi, upload bukti, approve, pembatalan + kuota, tracking, semua halaman admin, perintah owner WhatsApp, cron, guard hapus QRIS). Di PowerShell gunakan `$env:NAMA='nilai'` alih-alih prefix `NAMA=nilai`.

---

## 8. Struktur singkat

```
src/
  app/
    (customer) page, order, payment/[orderNumber], tracking
    admin/(protected)/ dashboard, orders, pickup, products, qris, settings, whatsapp, activity
    api/ orders, proof, tracking, public, admin, cron, webhooks/whatsapp
  components/ admin, customer, ui, brand
  lib/
    store/ sqlite.ts | supabase.ts (satu interface DataStore)
    orders/service.ts      orkestrasi + notifikasi
    whatsapp/               client, notifications, webhook bot
    security/               password, session, rate limit, upload sniffing
    validation/schemas.ts
supabase/migrations/0001_init.sql
tests/
docs/TESTING.md
```

---

## 9. Keamanan & batasan

- **Token tracking** tidak dapat ditebak; halaman pembayaran/tracking memerlukan token yang cocok.
- **Snapshot** menjamin perubahan harga/QRIS tidak mengubah pesanan lama.
- **Bukti bayar** diverifikasi manual; upload tidak otomatis melunasi pesanan.
- **Rate limit** in-memory per instance. Untuk multi-instance produksi, ganti dengan Upstash Redis/DB-backed limiter.
- **Logo, foto produk, dan QRIS placeholder** disediakan sebagai aset sementara; ganti dengan aset resmi CEPLERK sebelum go-live.
- Integrasi WhatsApp Cloud API dan Supabase belum diuji end-to-end tanpa kredensial nyata. Mode lokal sudah diuji otomatis dan manual.
- Pembayaran QRIS bersifat **statis** (nominal manual), bukan QRIS dinamis dengan callback payment gateway.

---

## 10. Deployment

### Netlify (panduan lengkap: [`docs/NETLIFY.md`](docs/NETLIFY.md))

1. Buat project Supabase → jalankan `supabase/migrations/0001_init.sql` →
   buat user Auth owner → daftarkan emailnya di `admin_users`.
2. Deploy `wa-bridge/` ke host yang selalu hidup (VPS/Railway/Render) dan
   scan QR — Netlify tidak bisa menjalankan bridge.
3. Push repo ke GitHub, lalu import ke Netlify (`netlify.toml` sudah ada).
4. Isi env: `DATA_MODE=supabase`, 3 key Supabase, `AUTH_SECRET`,
   `NEXT_PUBLIC_APP_URL`, `CRON_SECRET`, dan variabel WhatsApp.
5. Deploy (Node 24), lalu upload QRIS asli lewat **Admin → QRIS** karena
   `public/uploads` tidak ikut ter-deploy.
6. Uji skenario di [`docs/TESTING.md`](docs/TESTING.md) sebelum membagikan
   link order.

### Vercel

1. Push repo ke GitHub.
2. Import ke Vercel.
3. Tambahkan environment variables (minimal `NEXT_PUBLIC_APP_URL`, `AUTH_SECRET`, kredensial Supabase, `CRON_SECRET`; WhatsApp bila dipakai).
4. Deploy.
5. Jalankan migrasi Supabase, buat user Auth owner, upload QRIS asli.
6. Daftarkan webhook WhatsApp ke domain produksi.
7. Uji skenario di `docs/TESTING.md` sebelum membagikan link order.
