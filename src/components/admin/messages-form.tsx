"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_MESSAGES,
  MESSAGE_KEYS,
  MESSAGE_LABELS,
  MESSAGE_MAX_LENGTH,
  MESSAGE_PLACEHOLDERS,
  type MessageKey,
} from "@/lib/whatsapp/templates";

type Messages = Record<MessageKey, string>;
type Enabled = Record<MessageKey, boolean>;

export function MessagesForm({ initial, initialEnabled }: { initial: Messages; initialEnabled: Enabled }) {
  const router = useRouter();
  const [form, setForm] = useState<Messages>(initial);
  const [enabled, setEnabled] = useState<Enabled>(initialEnabled);
  const [saving, setSaving] = useState(false);

  function set(key: MessageKey, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function toggle(key: MessageKey, value: boolean) {
    setEnabled((prev) => ({ ...prev, [key]: value }));
  }

  function resetDefault(key: MessageKey) {
    set(key, DEFAULT_MESSAGES[key]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: form, enabled }),
      });
      const json = (await res.json()) as {
        error?: string;
        config?: { templates: Messages; enabled: Enabled };
      };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal menyimpan pesan.");
        return;
      }
      toast.success("Pesan bot berhasil disimpan.");
      if (json.config) {
        setForm(json.config.templates);
        setEnabled(json.config.enabled);
      }
      router.refresh();
    } catch {
      toast.error("Tidak dapat menyimpan pesan.");
    } finally {
      setSaving(false);
    }
  }

  const activeCount = MESSAGE_KEYS.filter((k) => enabled[k]).length;

  return (
    <form onSubmit={submit} className="space-y-5 pb-24">
      <section className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted">Variabel yang bisa dipakai</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {MESSAGE_PLACEHOLDERS.map((p) => (
            <span
              key={p.key}
              title={p.label}
              className="rounded-full border border-border bg-surface px-2.5 py-1 font-mono text-[10px] font-semibold text-ink"
            >
              {`{${p.key}}`}
            </span>
          ))}
        </div>
        <p className="mt-2 text-[10px] text-muted">
          Tulis variabel persis seperti di atas, lengkap dengan kurung kurawal. Bot mengganti otomatis saat mengirim.
          Matikan saklar untuk menghentikan sebuah pesan tanpa menghapus teksnya.
        </p>
      </section>

      <div className="space-y-4">
        {MESSAGE_KEYS.map((key) => {
          const label = MESSAGE_LABELS[key];
          const value = form[key] ?? "";
          const isOn = enabled[key];
          const isDefault = value.trim() === DEFAULT_MESSAGES[key].trim();
          return (
            <section
              key={key}
              className={`rounded-3xl border bg-white p-5 shadow-soft transition ${
                isOn ? "border-black/[0.06]" : "border-black/[0.06] opacity-70"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <Label htmlFor={`msg-${key}`} className="text-sm font-bold text-ink">
                    {label.title}
                  </Label>
                  <p className="mt-0.5 text-[11px] text-muted">{label.when}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={`text-[10px] font-bold uppercase tracking-[0.1em] ${isOn ? "text-success" : "text-muted"}`}>
                    {isOn ? "Aktif" : "Mati"}
                  </span>
                  <Switch checked={isOn} onCheckedChange={(v) => toggle(key, v)} aria-label={`Aktifkan ${label.title}`} />
                </div>
              </div>

              <textarea
                id={`msg-${key}`}
                value={value}
                onChange={(e) => set(key, e.target.value)}
                disabled={!isOn}
                rows={Math.min(12, Math.max(4, value.split("\n").length + 1))}
                maxLength={MESSAGE_MAX_LENGTH}
                className="mt-3 w-full resize-y rounded-2xl border border-border bg-surface px-3.5 py-3 font-mono text-xs leading-relaxed text-ink outline-none transition focus:border-brand focus:bg-white disabled:cursor-not-allowed disabled:opacity-60"
              />

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => resetDefault(key)}
                  disabled={isDefault}
                  className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[10px] font-semibold text-muted transition hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw className="h-3 w-3" /> Teks bawaan
                </button>
                <div className="flex items-center gap-2">
                  {isDefault ? (
                    <span className="rounded-full bg-surface px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted">
                      Bawaan
                    </span>
                  ) : (
                    <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-brand">
                      Diubah
                    </span>
                  )}
                  <span className="text-[10px] text-muted">
                    {value.length}/{MESSAGE_MAX_LENGTH}
                  </span>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Left-aligned so the floating "Powered by Netlify" badge (bottom-right) never covers it. */}
      <div className="fixed bottom-4 left-4 z-20 flex items-center gap-2 lg:left-72">
        <Button type="submit" loading={saving} className="shadow-lg">
          {!saving && <Save className="h-4 w-4" />} Simpan
        </Button>
        <span className="hidden rounded-full bg-white/90 px-3 py-1 text-[10px] font-semibold text-muted shadow-sm backdrop-blur sm:inline-flex">
          {activeCount}/{MESSAGE_KEYS.length} aktif
        </span>
      </div>
    </form>
  );
}
