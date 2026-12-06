"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Clock3,
  MessageCircle,
  Send,
  Sparkles,
  Terminal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import type { WhatsAppMessage } from "@/types";
import { formatDateTime, maskPhone } from "@/lib/format";
import { cn } from "@/lib/utils";

const QUICK_COMMANDS = [
  { label: "/help", text: "/help" },
  { label: "/summary", text: "/summary" },
  { label: "/orders", text: "/orders" },
  { label: "/price 15000", text: "/price 15000" },
  { label: "/quota 50", text: "/quota 50" },
  { label: "/open", text: "/open" },
  { label: "/close", text: "/close" },
  { label: "/qris", text: "/qris" },
  { label: "/pickup", text: "/pickup" },
];

export function WhatsAppConsole({
  messages,
  configured,
  whatsappEnabled,
  transport,
  ownerNumbers,
  defaultPhone,
}: {
  messages: WhatsAppMessage[];
  configured: boolean;
  whatsappEnabled: boolean;
  transport: "cloud" | "baileys";
  ownerNumbers: string[];
  defaultPhone: string;
}) {
  const router = useRouter();
  const [phoneNumber, setPhoneNumber] = useState(defaultPhone);
  const [text, setText] = useState("/help");
  const [mode, setMode] = useState<"inbound" | "outbound">("inbound");
  const [sending, setSending] = useState(false);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch("/api/admin/simulate-whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber, text, mode }),
      });
      const json = (await res.json()) as { error?: string; simulated?: boolean };
      if (!res.ok) {
        toast.error(json.error ?? "Simulator gagal.");
        return;
      }
      if (mode === "outbound") {
        toast.success(
          json.simulated
            ? "Pesan disimulasikan (Cloud API belum terkonfigurasi)."
            : "Pesan keluar dikirim ke Cloud API."
        );
      } else {
        toast.success("Pesan masuk diproses oleh bot.");
      }
      router.refresh();
    } catch {
      toast.error("Tidak dapat menghubungi server.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[340px,minmax(0,1fr)]">
      <div className="space-y-4">
        <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
            <Terminal className="h-4 w-4 text-brand" /> Simulator bot
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            {configured && transport === "baileys"
              ? "Pesan yang diproses akan dikirim sungguhan melalui bridge WhatsApp Web."
              : "Uji alur bot tanpa WhatsApp Cloud API. Pesan masuk diproses persis seperti webhook asli."}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-surface p-1">
            {(["inbound", "outbound"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-bold transition",
                  mode === value ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
                )}
              >
                {value === "inbound" ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                {value === "inbound" ? "Masuk" : "Keluar"}
              </button>
            ))}
          </div>

          <form onSubmit={send} className="mt-4 space-y-3">
            <div>
              <Label htmlFor="wa-phone">Nomor WhatsApp</Label>
              <Input
                id="wa-phone"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="mt-1.5"
                placeholder="6281234567890"
                required
              />
            </div>
            <div>
              <Label htmlFor="wa-text">{mode === "inbound" ? "Pesan masuk" : "Pesan keluar"}</Label>
              <Textarea
                id="wa-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="mt-1.5"
                rows={3}
                maxLength={1000}
                placeholder={mode === "inbound" ? "/help" : "Halo dari GEPRRREK"}
                required
              />
            </div>
            {mode === "inbound" ? (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_COMMANDS.map((cmd) => (
                  <button
                    key={cmd.label}
                    type="button"
                    onClick={() => setText(cmd.text)}
                    className="rounded-full border border-border bg-white px-2.5 py-1 font-mono text-[10px] font-semibold text-muted transition hover:border-brand/40 hover:text-brand"
                  >
                    {cmd.label}
                  </button>
                ))}
              </div>
            ) : null}
            <Button type="submit" className="w-full" loading={sending}>
              {!sending && <Send className="h-4 w-4" />}
              {mode === "inbound" ? "Proses sebagai pesan masuk" : "Kirim pesan keluar"}
            </Button>
          </form>

          <p className="mt-3 rounded-xl bg-warning/[0.07] p-2.5 text-[10px] leading-relaxed text-[#8A5A12]">
            Nomor owner di pengaturan akan diperlakukan sebagai owner. Nomor lain dianggap customer.
          </p>
        </section>

        <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
          <p className="flex items-center gap-2 text-xs font-bold text-ink">
            {configured ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Sparkles className="h-4 w-4 text-brand" />}
            {configured
              ? transport === "baileys"
                ? "Bridge WhatsApp Web aktif"
                : "Cloud API terhubung"
              : "Mode simulasi"}
          </p>
          <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
            {configured
              ? transport === "baileys"
                ? "Notifikasi dan balasan dikirim melalui bridge WhatsApp Web (Baileys). Pastikan bridge berjalan dan QR sudah dipindai."
                : "Notifikasi dan balasan bot dikirim ke nomor asli melalui Meta WhatsApp Cloud API."
              : transport === "baileys"
                ? "Bridge belum dikonfigurasi. Isi WHATSAPP_BRIDGE_URL dan WHATSAPP_BRIDGE_SECRET, lalu jalankan wa-bridge."
                : "Belum ada kredensial WhatsApp. Semua pesan hanya dicatat di log dan tidak dikirim."}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <Badge variant={whatsappEnabled ? "success" : "warning"}>
              {whatsappEnabled ? "Notifikasi aktif" : "Notifikasi nonaktif"}
            </Badge>
            {ownerNumbers.length ? (
              <Badge variant="outline">{ownerNumbers.length} nomor owner</Badge>
            ) : (
              <Badge variant="danger">Owner belum diatur</Badge>
            )}
          </div>
        </section>
      </div>

      <section className="overflow-hidden rounded-3xl border border-black/[0.06] bg-white shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.05] px-5 py-4">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
            <MessageCircle className="h-4 w-4 text-brand" /> Log pesan
          </p>
          <span className="text-[10px] font-semibold text-muted">{messages.length} pesan terakhir</span>
        </div>

        {messages.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Bot className="mx-auto h-9 w-9 text-muted" />
            <p className="mt-3 text-sm font-bold text-ink">Belum ada pesan</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
              Gunakan simulator di samping untuk menguji perintah owner atau alur customer.
            </p>
          </div>
        ) : (
          <ul className="max-h-[720px] divide-y divide-black/[0.04] overflow-y-auto">
            {messages.map((message) => {
              const inbound = message.direction === "INBOUND";
              return (
                <li key={message.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em]",
                        inbound ? "bg-brand/10 text-brand" : "bg-success/10 text-success"
                      )}
                    >
                      {inbound ? <ArrowDownLeft className="h-2.5 w-2.5" /> : <ArrowUpRight className="h-2.5 w-2.5" />}
                      {inbound ? "Masuk" : "Keluar"}
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-ink">{message.messageType}</span>
                    <span className="text-[10px] text-muted">{maskPhone(message.phoneNumber)}</span>
                    {message.deliveryStatus ? (
                      <span className="text-[10px] text-muted">· {message.deliveryStatus}</span>
                    ) : null}
                    <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted">
                      <Clock3 className="h-3 w-3" /> {formatDateTime(message.createdAt)}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-ink/85">
                    {message.body || "—"}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
