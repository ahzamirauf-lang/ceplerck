"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  Edit3,
  MapPin,
  Plus,
  Power,
  PowerOff,
  Save,
  Ticket,
  Truck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { OrderSession } from "@/types";
import { formatTime, pickupLabel, tomorrowInJakarta } from "@/lib/format";
import { cn } from "@/lib/utils";

interface FormState {
  sessionDate: string;
  maxQuantity: string;
  pickupStart: string;
  pickupEnd: string;
  pickupLocation: string;
  pickupFloor: string;
  pickupNotes: string;
  minQuantity: string;
  autoCloseOnFull: boolean;
  isOpen: boolean;
}

const EMPTY_FORM: FormState = {
  sessionDate: "",
  maxQuantity: "50",
  pickupStart: "09:00",
  pickupEnd: "09:30",
  pickupLocation: "BINUS University Bandung",
  pickupFloor: "Lantai 5",
  pickupNotes: "",
  minQuantity: "1",
  autoCloseOnFull: true,
  isOpen: true,
};

export function SessionManager({
  sessions,
  activeSessionId,
  initialSession,
}: {
  sessions: OrderSession[];
  activeSessionId: string | null;
  initialSession: OrderSession | null;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"create" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(() => ({
    ...EMPTY_FORM,
    sessionDate: tomorrowInJakarta(),
    pickupLocation: initialSession?.pickupLocation ?? EMPTY_FORM.pickupLocation,
    pickupFloor: initialSession?.pickupFloor ?? EMPTY_FORM.pickupFloor,
    pickupNotes: initialSession?.pickupNotes ?? "",
    minQuantity: String(initialSession?.minQuantity ?? 1),
  }));
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [closeReason, setCloseReason] = useState("Kuota operasional ditutup sementara.");

  const sorted = useMemo(
    () => [...sessions].sort((a, b) => b.sessionDate.localeCompare(a.sessionDate)),
    [sessions]
  );

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function openCreate() {
    setMode("create");
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      sessionDate: tomorrowInJakarta(),
      pickupLocation: initialSession?.pickupLocation ?? EMPTY_FORM.pickupLocation,
      pickupFloor: initialSession?.pickupFloor ?? EMPTY_FORM.pickupFloor,
      pickupNotes: initialSession?.pickupNotes ?? "",
      minQuantity: String(initialSession?.minQuantity ?? 1),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openEdit(session: OrderSession) {
    setMode("edit");
    setEditingId(session.id);
    setForm({
      sessionDate: session.sessionDate,
      maxQuantity: String(session.maxQuantity),
      pickupStart: session.pickupStart.slice(0, 5),
      pickupEnd: session.pickupEnd.slice(0, 5),
      pickupLocation: session.pickupLocation,
      pickupFloor: session.pickupFloor,
      pickupNotes: session.pickupNotes,
      minQuantity: String(session.minQuantity),
      autoCloseOnFull: session.autoCloseOnFull,
      isOpen: !session.manualClosed,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const body = {
        action: mode === "edit" ? "update" : "create",
        id: editingId,
        sessionDate: form.sessionDate,
        maxQuantity: Number(form.maxQuantity),
        pickupStart: form.pickupStart,
        pickupEnd: form.pickupEnd,
        pickupLocation: form.pickupLocation,
        pickupFloor: form.pickupFloor,
        pickupNotes: form.pickupNotes,
        minQuantity: Number(form.minQuantity),
        autoCloseOnFull: form.autoCloseOnFull,
        isOpen: form.isOpen,
      };
      const res = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal menyimpan sesi.");
        return;
      }
      toast.success(mode === "edit" ? "Sesi berhasil diperbarui." : "Sesi baru dibuat.");
      setMode(null);
      setEditingId(null);
      router.refresh();
    } catch {
      toast.error("Tidak dapat menyimpan sesi.");
    } finally {
      setSaving(false);
    }
  }

  async function action(session: OrderSession, kind: "open" | "close" | "activate", reason?: string) {
    setBusyId(session.id);
    try {
      const res = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: kind, id: session.id, reason }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Aksi sesi gagal.");
        return;
      }
      toast.success(
        kind === "open"
          ? "Pesanan berhasil dibuka."
          : kind === "close"
            ? "Pesanan berhasil ditutup."
            : "Sesi aktif berhasil diubah."
      );
      router.refresh();
    } catch {
      toast.error("Tidak dapat menghubungi server.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      {activeSessionId ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-brand/15 bg-brand/[0.04] p-4 text-[11px] leading-relaxed text-muted">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          Sesi aktif menentukan sesi yang dipakai customer saat memesan. Pastikan tanggal, kuota, dan jadwal pickup sudah benar sebelum membagikan link order.
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-danger/20 bg-danger/[0.05] p-4">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            <p className="text-xs font-semibold text-danger">Belum ada sesi aktif. Customer belum bisa memesan.</p>
          </div>
        </div>
      )}

      {mode ? (
        <form onSubmit={save} className="rounded-3xl border border-brand/20 bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand">
                {mode === "edit" ? "Edit sesi pickup" : "Sesi pickup baru"}
              </p>
              <p className="mt-1 text-xs text-muted">Atur slot dan kuota pesanan.</p>
            </div>
            <button
              type="button"
              aria-label="Tutup form"
              onClick={() => setMode(null)}
              className="rounded-full p-1.5 text-muted transition hover:bg-surface hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Label htmlFor="session-date">Tanggal pickup</Label>
              <Input
                id="session-date"
                type="date"
                value={form.sessionDate}
                min={tomorrowInJakarta()}
                onChange={(e) => set("sessionDate", e.target.value)}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="max-quota">Kuota maksimal (bungkus)</Label>
              <Input
                id="max-quota"
                type="number"
                min={1}
                max={10000}
                value={form.maxQuantity}
                onChange={(e) => set("maxQuantity", e.target.value)}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="min-quota">Minimum order</Label>
              <Input
                id="min-quota"
                type="number"
                min={1}
                max={50}
                value={form.minQuantity}
                onChange={(e) => set("minQuantity", e.target.value)}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="start-time">Jam mulai</Label>
              <Input
                id="start-time"
                type="time"
                value={form.pickupStart}
                onChange={(e) => set("pickupStart", e.target.value)}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="end-time">Jam selesai</Label>
              <Input
                id="end-time"
                type="time"
                value={form.pickupEnd}
                onChange={(e) => set("pickupEnd", e.target.value)}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="session-status">Status saat dibuat</Label>
              <Select
                id="session-status"
                value={form.isOpen ? "open" : "closed"}
                onChange={(e) => set("isOpen", e.target.value === "open")}
                className="mt-1.5"
              >
                <option value="open">Buka</option>
                <option value="closed">Tutup</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="location">Lokasi pickup</Label>
              <Input
                id="location"
                value={form.pickupLocation}
                onChange={(e) => set("pickupLocation", e.target.value)}
                className="mt-1.5"
                maxLength={160}
                required
              />
            </div>
            <div>
              <Label htmlFor="floor">Lantai / detail lokasi</Label>
              <Input
                id="floor"
                value={form.pickupFloor}
                onChange={(e) => set("pickupFloor", e.target.value)}
                className="mt-1.5"
                maxLength={80}
                placeholder="Contoh: Lantai 5"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Label htmlFor="pickup-notes">Catatan pickup (opsional)</Label>
              <Textarea
                id="pickup-notes"
                value={form.pickupNotes}
                onChange={(e) => set("pickupNotes", e.target.value)}
                className="mt-1.5"
                rows={3}
                maxLength={500}
                placeholder="Contoh: Temui tim GEPRRREK di lobi lantai 5. Tunjukkan nomor pesanan."
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface p-3.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-ink">
              <input
                type="checkbox"
                checked={form.autoCloseOnFull}
                onChange={(e) => set("autoCloseOnFull", e.target.checked)}
                className="h-4 w-4 rounded border-border text-brand focus:ring-brand"
              />
              Tutup otomatis saat kuota penuh
            </label>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setMode(null)} disabled={saving}>
                Batal
              </Button>
              <Button type="submit" loading={saving}>
                {!saving && <Save className="h-4 w-4" />} {mode === "edit" ? "Simpan perubahan" : "Buat sesi"}
              </Button>
            </div>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted">
            <Truck className="h-4 w-4 text-brand" /> {sessions.length} sesi tercatat
          </div>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> Sesi baru
          </Button>
        </div>
      )}

      <div className="grid gap-4">
        {sorted.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-white px-6 py-12 text-center">
            <CalendarClock className="mx-auto h-8 w-8 text-muted" />
            <p className="mt-3 text-sm font-bold text-ink">Belum ada sesi pickup</p>
            <p className="mt-1 text-xs text-muted">Buat sesi pertama agar customer bisa memesan.</p>
            <Button size="sm" className="mt-4" onClick={openCreate}><Plus className="h-4 w-4" /> Buat sesi</Button>
          </div>
        ) : (
          sorted.map((session) => {
            const active = session.id === activeSessionId;
            const percent = session.maxQuantity ? (session.reservedQuantity / session.maxQuantity) * 100 : 0;
            return (
              <section
                key={session.id}
                className={cn(
                  "rounded-3xl border bg-white p-5 shadow-soft transition",
                  active ? "border-brand/35 ring-1 ring-brand/10" : "border-black/[0.06]"
                )}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-extrabold tracking-tight text-ink">{pickupLabel(session.sessionDate)}</h2>
                      {active ? <Badge variant="default"><Check className="h-3 w-3" /> Sesi aktif</Badge> : null}
                      <Badge variant={session.manualClosed ? "danger" : session.isOpen ? "success" : "warning"}>
                        {session.manualClosed ? "Ditutup manual" : session.isOpen ? "Open" : session.closedReason === "QUOTA_FULL" ? "Kuota penuh" : "Closed"}
                      </Badge>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> {formatTime(session.pickupStart)}–{formatTime(session.pickupEnd)} WIB</span>
                      <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {session.pickupLocation}{session.pickupFloor ? `, ${session.pickupFloor}` : ""}</span>
                    </p>
                    {session.pickupNotes ? <p className="mt-2 max-w-2xl text-[10px] leading-relaxed text-muted">{session.pickupNotes}</p> : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!active ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void action(session, "activate")}
                        loading={busyId === session.id}
                        disabled={Boolean(busyId)}
                      >
                        <ArrowRight className="h-3.5 w-3.5" /> Jadikan aktif
                      </Button>
                    ) : null}
                    <Button size="sm" variant="outline" onClick={() => openEdit(session)}>
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                    {session.manualClosed ? (
                      <Button
                        size="sm"
                        variant="success"
                        onClick={() => void action(session, "open")}
                        loading={busyId === session.id}
                        disabled={Boolean(busyId)}
                      >
                        <Power className="h-3.5 w-3.5" /> Buka
                      </Button>
                    ) : (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button size="sm" variant="destructive" disabled={Boolean(busyId)}>
                            <PowerOff className="h-3.5 w-3.5" /> Tutup
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Tutup pesanan untuk sesi ini?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Customer tidak bisa membuat pesanan baru. Kuota dan pesanan lama tidak berubah.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <label className="text-xs font-semibold text-ink">
                            Alasan penutupan
                            <Input value={closeReason} onChange={(e) => setCloseReason(e.target.value)} className="mt-1.5" maxLength={200} />
                          </label>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Batal</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={(e) => {
                                e.preventDefault();
                                void action(session, "close", closeReason.trim() || "MANUAL");
                              }}
                            >
                              Tutup pesanan
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr),180px]">
                  <div className="rounded-2xl bg-surface p-4">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-muted">Kuota terpakai</span>
                      <span className="font-bold text-ink">
                        {session.reservedQuantity} / {session.maxQuantity} bungkus
                      </span>
                    </div>
                    <Progress
                      value={session.reservedQuantity}
                      max={Math.max(session.maxQuantity, 1)}
                      className="mt-2"
                      barClassName={percent >= 100 ? "bg-danger" : percent >= 80 ? "bg-warning" : "bg-brand"}
                    />
                    <p className="mt-1.5 text-[10px] text-muted">
                      Sisa {Math.max(0, session.maxQuantity - session.reservedQuantity)} bungkus · min. {session.minQuantity} per order
                    </p>
                  </div>
                  <div className="flex items-center gap-2 rounded-2xl bg-brand-deep p-3.5 text-white">
                    <Ticket className="h-5 w-5 text-brand-yellow" />
                    <div>
                      <p className="text-[9px] uppercase tracking-[0.12em] text-white/40">Auto close</p>
                      <p className="text-xs font-bold">{session.autoCloseOnFull ? "Aktif" : "Nonaktif"}</p>
                    </div>
                  </div>
                </div>
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}
