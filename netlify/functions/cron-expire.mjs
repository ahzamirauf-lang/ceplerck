/**
 * Netlify scheduled function: menjalankan /api/cron/expire setiap 10 menit.
 *
 * Netlify menyediakan env:
 *   URL          -> URL utama situs (https://<site>.netlify.app)
 *   CRON_SECRET  -> secret yang sama dengan env aplikasi
 *
 * Catatan: scheduled function punya batas eksekusi 30 detik.
 */
export default async (req) => {
  const nextRun = await req
    .json()
    .then((body) => body?.next_run ?? null)
    .catch(() => null);

  const base = process.env.URL || process.env.DEPLOY_PRIME_URL;
  const secret = process.env.CRON_SECRET;

  if (!base || !secret) {
    console.error("[cron-expire] URL atau CRON_SECRET belum diset");
    return new Response("Missing URL or CRON_SECRET", { status: 500 });
  }

  try {
    const res = await fetch(`${base}/api/cron/expire`, {
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(25_000),
    });
    const body = await res.text();
    console.log("[cron-expire]", res.status, `next_run=${nextRun ?? "-"}`, body.slice(0, 300));
    return new Response(body, { status: res.status });
  } catch (error) {
    console.error("[cron-expire] gagal", error);
    return new Response("Cron request failed", { status: 500 });
  }
};

export const config = {
  schedule: "*/10 * * * *",
};
