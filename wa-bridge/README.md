# CEPLERK WhatsApp Bridge (Baileys)

Bridge tidak resmi yang menghubungkan **nomor WhatsApp biasa** (WhatsApp Web)
dengan aplikasi CEPLERK. Nomor di-scan lewat QR, lalu pesan diteruskan ke
`/api/webhooks/whatsapp` dan balasan dikirim kembali lewat bridge.

> ⚠️ Ini bukan WhatsApp Cloud API resmi. Penggunaan library tidak resmi
> berpotensi melanggar ToS WhatsApp dan menyebabkan nomor diblokir.
> Gunakan nomor cadangan, bukan nomor utama bisnis.

## Cara kerja

```
WhatsApp  <--Baileys-->  wa-bridge  <--HTTP-->  CEPLERK Next.js
```

- **Pesan masuk** dinormalisasi ke format Meta lalu dikirim ke
  `CEPLERCK_WEBHOOK_URL` dengan header `x-bridge-secret`.
- **Pesan keluar** dari `src/lib/whatsapp/client.ts` dikirim ke bridge lewat
  `POST /send`.
- **Tombol** Meta (interactive reply) diubah menjadi daftar angka; balasan
  `1`, `2`, dst. dipetakan kembali ke ID tombol asli.
- **Gambar** (bukti bayar / QRIS) diunduh bridge, disimpan di `media/`, lalu
  diekspos lewat `GET /media/<file>` agar CEPLERK bisa mengambilnya.

## Setup

### 1. Install dependency

```bash
cd wa-bridge
npm install
```

### 2. Buat `.env`

```bash
copy .env.example .env
```

Isi minimal:

```env
BRIDGE_SECRET=string-acak-panjang
CEPLERCK_WEBHOOK_URL=http://127.0.0.1:3000/api/webhooks/whatsapp
BRIDGE_PUBLIC_URL=http://127.0.0.1:3001
```

Generate secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Aktifkan transport di CEPLERK

Tambahkan ke `.env.local` di root project:

```env
WHATSAPP_TRANSPORT=baileys
WHATSAPP_BRIDGE_URL=http://127.0.0.1:3001
WHATSAPP_BRIDGE_SECRET=string-yang-sama-dengan-BRIDGE_SECRET
WHATSAPP_OWNER_NUMBER=6281234567890
```

Lalu restart `npm run dev`.

### 4. Jalankan bridge

```bash
npm start
```

Atau dari root project:

```bash
npm run wa:bridge
```

### 5. Scan QR

Buka `http://127.0.0.1:3001/qr` (atau lihat QR di terminal), lalu di WhatsApp:

**Perangkat Tertaut → Tautkan perangkat → scan QR.**

Sesi disimpan di `wa-bridge/auth/`, jadi tidak perlu scan ulang setiap restart.

### 6. Tes

- `GET http://127.0.0.1:3001/health` → `{ "ok": true, "connected": true }`
- Kirim `/help` dari nomor owner ke nomor bot.
- Buat pesanan dari website → customer & owner menerima notifikasi.

## Endpoint bridge

| Method | Path | Keterangan |
|---|---|---|
| GET | `/health` | status koneksi, user, QR |
| GET | `/qr` | halaman QR untuk scan |
| GET | `/media/<file>` | media masuk (gambar) |
| POST | `/send` | kirim pesan (dipakai CEPLERK) |
| POST | `/read` | tandai pesan dibaca |

`/send` dan `/read` memerlukan header `x-bridge-secret` bila `BRIDGE_SECRET` diisi.

## Catatan produksi

- Jalankan bridge di server yang sama dengan CEPLERK, atau pastikan
  `WHATSAPP_BRIDGE_URL`, `BRIDGE_PUBLIC_URL`, dan `NEXT_PUBLIC_APP_URL`
  saling bisa dijangkau.
- Bridge harus selalu hidup (PM2, systemd, Docker, Railway, dll.).
- Jangan expose bridge ke internet tanpa HTTPS + secret.
- Jika muncul `logged out`, hapus folder `auth/` lalu jalankan ulang dan scan
  QR baru.
