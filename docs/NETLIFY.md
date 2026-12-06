# Deploy CEPLERK ke Netlify

Panduan lengkap: apa yang sudah disiapkan, apa yang masih harus kamu selesaikan,
dan urutan deploy yang aman.

---

## 1. Yang sudah disiapkan di repo

| File | Fungsi |
|---|---|
| `netlify.toml` | Build command, publish `.next`, Node 24 |
| `netlify/functions/cron-expire.mjs` | Cron tiap 10 menit → `/api/cron/expire` |
| `src/middleware.ts` | Refresh sesi Supabase Auth untuk `/admin` dan `/api/admin` |
| `src/lib/storage.ts` | Upload ke Supabase Storage saat `DATA_MODE=supabase` |
| `supabase/migrations/0001_init.sql` | Skema, RLS, bucket `ceplerck-assets`, seed |

`vercel.json` tidak dipakai Netlify — boleh dibiarkan, tidak berpengaruh.

---

## 2. Yang masih kurang (harus kamu siapkan)

### 2.1 Supabase (wajib)

1. Buat project di <https://supabase.com> (region terdekat: Singapore).
2. Buka **SQL Editor** → tempel isi `supabase/migrations/0001_init.sql` → Run.
   Atau lewat CLI: `supabase link` lalu `supabase db push`.
3. **Authentication → Users → Add user** — buat user owner
   (mis. `owner@ceplerck.id`) dengan password kuat. Konfirmasi email.
4. Daftarkan email itu di tabel `admin_users` supaya dianggap admin:

   ```sql
   insert into public.admin_users (email, name, role)
   values ('owner@ceplerck.id', 'Owner CEPLERK', 'owner')
   on conflict (email) do nothing;
   ```

   Saat login pertama di aplikasi, `auth_user_id` akan otomatis di-link
   berdasarkan email.

5. Ambil kredensial di **Project Settings → API**:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` → `SUPABASE_SERVICE_ROLE_KEY` (**rahasia, server-only**)

> Catatan: project Supabase gratis di-pause otomatis setelah ±7 hari tanpa
> aktivitas. Untuk produksi, pakai plan berbayar atau pastikan ada trafik.

### 2.2 Host publik untuk bridge WhatsApp (wajib bila transport = baileys)

Netlify **tidak bisa** menjalankan bridge Baileys, karena:

- Bridge butuh proses long-lived + koneksi WebSocket terus-menerus.
- Netlify Functions bersifat serverless dan dibatasi waktu eksekusi.
- Sesi login WhatsApp (`wa-bridge/auth/`) harus tersimpan permanen.

Bridge harus jalan di host yang selalu hidup, misalnya:

- **VPS** (DigitalOcean, Contabo, IDCloudHost) + PM2/systemd
- **Railway**, **Render**, **Fly.io** (worker/background service)
- Docker di server sendiri

Syarat host:

- Node.js ≥ 20 (disarankan 24)
- Disk permanen untuk `wa-bridge/auth/`, `wa-bridge/media/`, `wa-bridge/data/`
- Domain/HTTPS publik, mis. `https://wa.ceplerck.id`

Set env bridge di host tersebut:

```env
BRIDGE_HOST=0.0.0.0
BRIDGE_PORT=3001
BRIDGE_PUBLIC_URL=https://wa.ceplerck.id
BRIDGE_SECRET=<secret-acak-panjang>
CEPLERCK_WEBHOOK_URL=https://<site>.netlify.app/api/webhooks/whatsapp
AUTH_DIR=/data/auth
MEDIA_DIR=/data/media
```

Generate secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2.3 Repository Git (wajib untuk deploy via Git)

Folder ini belum berupa repo Git. Pilihan:

**A. Via GitHub (disarankan)**

```bash
git init
git add .
git commit -m "CEPLERK siap deploy Netlify"
git branch -M main
git remote add origin https://github.com/<user>/<repo>.git
git push -u origin main
```

Lalu di Netlify: **Add new site → Import an existing project → GitHub**.

**B. Via Netlify CLI (tanpa GitHub)**

```bash
npm i -g netlify-cli
netlify login
netlify init          # buat/link site
netlify deploy --build --prod
```

### 2.4 Aset & data produksi

- **QRIS asli** — `public/uploads` di-gitignore, jadi file QRIS tidak ikut
  ter-deploy. Setelah deploy, login admin → **QRIS** → upload gambar QRIS resmi.
  Selama QRIS kosong, pembuatan pesanan diblokir (by design).
- **Foto produk & logo** — ganti placeholder dengan aset resmi lewat
  **Admin → Produk** / simpan di `public/brand/`.
- **Pickup & kuota** — sesuaikan di **Admin → Pickup** sebelum membagikan link.

---

## 3. Environment variables di Netlify

Set di **Site configuration → Environment variables → Add a variable**
(scope: *All deploys* / *Functions*).

### Wajib

| Key | Contoh / catatan |
|---|---|
| `DATA_MODE` | `supabase` (paksa Supabase, jangan `auto`) |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key — **rahasia** |
| `AUTH_SECRET` | ≥ 32 karakter acak |
| `NEXT_PUBLIC_APP_URL` | `https://<site>.netlify.app` (tanpa slash) |
| `CRON_SECRET` | secret acak untuk `/api/cron/expire` |

### WhatsApp (pilih salah satu transport)

**Baileys / WhatsApp Web**

| Key | Nilai |
|---|---|
| `WHATSAPP_TRANSPORT` | `baileys` |
| `WHATSAPP_BRIDGE_URL` | `https://wa.ceplerck.id` |
| `WHATSAPP_BRIDGE_SECRET` | **sama persis** dengan `BRIDGE_SECRET` di host bridge |
| `WHATSAPP_OWNER_NUMBER` | `62812xxxxxxx` (boleh lebih dari satu, pisah koma) |

**Meta Cloud API (resmi)**

| Key | Nilai |
|---|---|
| `WHATSAPP_TRANSPORT` | `cloud` |
| `WHATSAPP_ACCESS_TOKEN` | token Meta |
| `WHATSAPP_PHONE_NUMBER_ID` | phone number id |
| `WHATSAPP_VERIFY_TOKEN` | token verifikasi webhook |
| `WHATSAPP_APP_SECRET` | app secret (wajib di produksi) |
| `WHATSAPP_OWNER_NUMBER` | `62812xxxxxxx` |

`ADMIN_EMAIL` / `ADMIN_PASSWORD` **tidak dipakai** di mode Supabase
(login memakai Supabase Auth). Boleh tidak diisi.

---

## 4. Urutan deploy

1. **Supabase**: buat project → jalankan migrasi → buat user Auth → insert
   `admin_users` → salin 3 key.
2. **Bridge**: deploy ke VPS/Railway/Render → set env → jalankan →
   buka `/qr` → scan dari WhatsApp → pastikan `/health` = `connected: true`.
3. **Git**: push repo ke GitHub.
4. **Netlify**: import repo → biarkan Netlify membaca `netlify.toml`.
5. **Env**: isi semua variabel di atas, terutama `NEXT_PUBLIC_APP_URL` dan
   `CRON_SECRET` **sebelum** build pertama.
6. **Deploy**. Build memakai Node 24 (`NODE_VERSION=24`).
7. **Verifikasi**:
   - `https://<site>.netlify.app/` tampil.
   - Login admin dengan user Supabase berhasil.
   - Upload QRIS lewat admin.
   - Buat pesanan uji dari HP.
   - Kirim `/help` dari nomor owner ke nomor bot.
   - Cek **Admin → WhatsApp** log berstatus `sent`, bukan `failed`.
8. **Cron**: Netlify otomatis mendaftarkan `cron-expire` (tiap 10 menit).
   Cek di **Functions → cron-expire → Logs**.

---

## 5. Yang perlu diperhatikan setelah deploy

- **Filesystem Netlify read-only** (kecuali `/tmp`). Semua upload harus lewat
  Supabase Storage — sudah otomatis saat `DATA_MODE=supabase`.
- **`public/uploads` tidak ikut ter-deploy** → QRIS wajib di-upload ulang
  lewat admin setelah deploy.
- **Bridge harus selalu hidup.** Kalau bridge mati, notifikasi tercatat
  `failed` dan bot tidak membalas.
- **Rate limit login** disimpan di memori per-instance function. Di Netlify
  tetap berfungsi, tapi tidak seketat single-server.
- **Batas payload Netlify Functions ±6 MB**, sementara aplikasi membatasi
  upload 5 MB — aman.
- **Baileys tidak resmi** dan berisiko nomor diblokir WhatsApp. Gunakan nomor
  cadangan, bukan nomor bisnis utama.
- **Jangan** menaruh `SUPABASE_SERVICE_ROLE_KEY` atau `AUTH_SECRET` di
  variabel `NEXT_PUBLIC_*`.

---

## 6. Kalau mau kembali ke Cloud API

Ubah di Netlify env:

```env
WHATSAPP_TRANSPORT=cloud
```

lalu isi kredensial Meta dan daftarkan webhook
`https://<site>.netlify.app/api/webhooks/whatsapp` di Meta Developer Console
dengan `WHATSAPP_VERIFY_TOKEN`. Bridge bisa dimatikan.
