"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  DEFAULT_MESSAGES,
  MESSAGE_KEYS,
  MESSAGE_LABELS,
  MESSAGE_MAX_LENGTH,
  MESSAGE_PLACEHOLDERS,
  type MessageKey,
} from "@/lib/whatsapp/templates";

type Messages = Record<MessageKey, string>;

export function MessagesForm({ initial }: { initial: Messages }) {
  const router = useRouter();
  const [form, setForm] = useState<Messages>(initial);
  const [saving, setSaving] = useState(false);

  function set(key: MessageKey, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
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
        body: JSON.stringify({ messages: form }),
      });
      const json = (await res.json()) as { error?: string; messages?: Messages };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal menyimpan pesan.");
        return;
      }
      toast.success("Pesan bot berhasil disimpan.");
      if (json.messages) setForm(json.messages);
      router.refresh();
    } catch {
      toast.error("Tidak dapat menyimpan pesan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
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
        </p>
      </section>

      <div className="space-y-4">
        {MESSAGE_KEYS.map((key) => {
          const label = MESSAGE_LABELS[key];
          const value = form[key] ?? "";
          const isDefault = value.trim() === DEFAULT_MESSAGES[key].trim();
          return (
            <section key={key} className="rounded-3xl border border-black/[0.06] bg-white p-5 shadow-soft">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Label htmlFor={`msg-${key}`} className="text-sm font-bold text-ink">
                    {label.title}
                  </Label>
                  <p className="mt-0.5 text-[11px] text-muted">{label.when}</p>
                </div>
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
                  <button
                    type="button"
                    onClick={() => resetDefault(key)}
                    disabled={isDefault}
                    className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[10px] font-semibold text-muted transition hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <RotateCcw className="h-3 w-3" /> Teks bawaan
                  </button>
                </div>
              </div>
              <textarea
                id={`msg-${key}`}
                value={value}
                onChange={(e) => set(key, e.target.value)}
                rows={Math.min(12, Math.max(4, value.split("\n").length + 1))}
                maxLength={MESSAGE_MAX_LENGTH}
                className="mt-3 w-full resize-y rounded-2xl border border-border bg-surface px-3.5 py-3 font-mono text-xs leading-relaxed text-ink outline-none transition focus:border-brand focus:bg-white"
              />
              <p className="mt-1 text-right text-[10px] text-muted">
                {value.length}/{MESSAGE_MAX_LENGTH}
              </p>
            </section>
          );
        })}
      </div>

      <div className="sticky bottom-4 z-10 flex justify-end">
        <Button type="submit" loading={saving} className="shadow-lg">
          {!saving && <Save className="h-4 w-4" />} Simpan semua pesan
        </Button>
      </div>
    </form>
  );
}
