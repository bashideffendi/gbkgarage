"use client";

import { CalendarCheckIcon, EyeIcon, EyeOffIcon, KeyRoundIcon, MessageCircleIcon, PencilIcon, PlusIcon, RotateCcwIcon, SkipForwardIcon, UserXIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { WaSendDialog, type WaTarget } from "@/components/admin/wa-send-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action";
import {
  anonymizeCustomer,
  createCampaign,
  moderateReview,
  rotateCardToken,
  setRecipientStatus,
  updateCustomer,
  updateReminder,
} from "@/modules/crm/actions";
import { SEGMENTS } from "@/modules/crm/service";
import { WA_TEMPLATES } from "@/modules/notify/templates";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  function run<T>(call: () => Promise<ActionResult<T>>, success: string | ((d: T) => string), after?: (d: T) => void) {
    start(async () => {
      const res = await call();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(typeof success === "function" ? success(res.data) : success);
      after?.(res.data);
      router.refresh();
    });
  }
  return { pending, run };
}

/** Tombol "Kirim WA" + dialog pratinjau (dipakai pengingat, kampanye, kartu pelanggan). */
export function WaButton({ target, title, label = "Kirim WA", variant = "outline", size = "sm" }: { target: WaTarget; title: string; label?: string; variant?: "outline" | "default" | "ghost"; size?: "sm" | "default" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)}>
        <MessageCircleIcon aria-hidden /> {label}
      </Button>
      <WaSendDialog target={open ? target : null} title={title} open={open} onOpenChange={setOpen} onSent={() => router.refresh()} />
    </>
  );
}

export type CustomerFormValue = { id: string; name: string; phone: string; email: string | null; address: string | null; notes: string | null; tags: string[]; waOptOut: boolean };

export function CustomerEditDialog({ customer }: { customer: CustomerFormValue }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [form, setForm] = useState(() => ({
    name: customer.name,
    phone: customer.phone,
    email: customer.email ?? "",
    address: customer.address ?? "",
    notes: customer.notes ?? "",
    tags: customer.tags.join(", "),
    waOptOut: customer.waOptOut,
  }));
  const set = (k: "name" | "phone" | "email" | "address" | "notes" | "tags") => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await updateCustomer({ id: customer.id, ...form, tags: form.tags.split(",") });
      if (!res.ok) {
        setErrors(Object.fromEntries(Object.entries(res.fieldErrors ?? {}).map(([k, v]) => [k, v?.[0]])));
        toast.error(res.error);
        return;
      }
      toast.success("Data pelanggan disimpan.");
      setOpen(false);
      router.refresh();
    });
  }
  const err = (k: string) => (errors[k] ? [{ message: errors[k] }] : []);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <PencilIcon aria-hidden /> Ubah
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Ubah data pelanggan</DialogTitle>
          </DialogHeader>
          <form id="customer-form" onSubmit={submit} noValidate>
            <FieldGroup>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!errors.name}>
                  <FieldLabel htmlFor="cus-name">Nama</FieldLabel>
                  <Input id="cus-name" value={form.name} onChange={set("name")} />
                  <FieldError errors={err("name")} />
                </Field>
                <Field data-invalid={!!errors.phone}>
                  <FieldLabel htmlFor="cus-phone">Nomor HP/WA</FieldLabel>
                  <Input id="cus-phone" type="tel" inputMode="tel" value={form.phone} onChange={set("phone")} />
                  <FieldError errors={err("phone")} />
                </Field>
              </div>
              <Field data-invalid={!!errors.email}>
                <FieldLabel htmlFor="cus-email">Email</FieldLabel>
                <Input id="cus-email" type="email" value={form.email} onChange={set("email")} />
                <FieldError errors={err("email")} />
              </Field>
              <Field>
                <FieldLabel htmlFor="cus-address">Alamat</FieldLabel>
                <Input id="cus-address" value={form.address} onChange={set("address")} />
              </Field>
              <Field>
                <FieldLabel htmlFor="cus-tags">Tag</FieldLabel>
                <Input id="cus-tags" value={form.tags} onChange={set("tags")} placeholder="Mis. Sirioners, langganan" />
                <FieldDescription>Pisahkan dengan koma.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="cus-notes">Catatan</FieldLabel>
                <Textarea id="cus-notes" rows={3} value={form.notes} onChange={set("notes")} />
              </Field>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 size-4" checked={form.waOptOut} onChange={(e) => setForm((f) => ({ ...f, waOptOut: e.target.checked }))} />
                <span>
                  Tidak mau dikirimi pengingat & kampanye WA
                  <span className="block text-[12px] text-muted-foreground">Pengingat yang masih antre ikut dilewati.</span>
                </span>
              </label>
            </FieldGroup>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="customer-form" disabled={pending}>
              {pending ? <Spinner /> : null}
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ConfirmButton({
  label,
  icon,
  title,
  description,
  confirmLabel,
  destructive,
  onConfirm,
  pending,
}: {
  label: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: (close: () => void) => void;
  pending: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} className={destructive ? "text-urgent hover:text-urgent" : undefined}>
        {icon} {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button variant={destructive ? "destructive" : "default"} disabled={pending} onClick={() => onConfirm(() => setOpen(false))}>
              {pending ? <Spinner /> : null}
              {confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function RotateCardButton({ customerId }: { customerId: string }) {
  const { pending, run } = useAction();
  return (
    <ConfirmButton
      label="Ganti link kartu"
      icon={<KeyRoundIcon aria-hidden />}
      title="Ganti link kartu pelanggan?"
      description="Link kartu lama langsung tidak berlaku. Kirim link baru ke pelanggan lewat WA."
      confirmLabel="Ganti link"
      pending={pending}
      onConfirm={(close) => run(() => rotateCardToken({ customerId }), "Link kartu diganti.", close)}
    />
  );
}

export function AnonymizeButton({ customerId }: { customerId: string }) {
  const { pending, run } = useAction();
  return (
    <ConfirmButton
      label="Anonimkan"
      icon={<UserXIcon aria-hidden />}
      title="Anonimkan pelanggan ini?"
      description="Nama, nomor HP, email, alamat, catatan, dan plat diganti permanen. Riwayat transaksi tetap ada untuk laporan. Tidak bisa dibatalkan."
      confirmLabel="Anonimkan permanen"
      destructive
      pending={pending}
      onConfirm={(close) => run(() => anonymizeCustomer({ customerId }), "Data pelanggan dianonimkan.", close)}
    />
  );
}

export function ReminderActions({ id, kind, plate }: { id: string; kind: "PERIODIC" | "FOLLOW_UP" | "DECLINED_WORK"; plate: string }) {
  const { pending, run } = useAction();
  const templateKey = kind === "PERIODIC" ? "service_due" : kind === "FOLLOW_UP" ? "follow_up" : "declined_work";
  return (
    <div className="flex flex-wrap items-center gap-1">
      <WaButton target={{ templateKey, entity: "reminder", entityId: id }} title={`${WA_TEMPLATES[templateKey].label} · ${plate}`} />
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => updateReminder({ id, status: "BOOKED" }), "Ditandai sudah booking.")}>
        <CalendarCheckIcon aria-hidden /> Sudah booking
      </Button>
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => updateReminder({ id, status: "SKIPPED" }), "Pengingat dilewati.")}>
        <SkipForwardIcon aria-hidden /> Lewati
      </Button>
    </div>
  );
}

export function ReminderRequeue({ id }: { id: string }) {
  const { pending, run } = useAction();
  return (
    <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => updateReminder({ id, status: "QUEUED" }), "Dikembalikan ke antrean.")}>
      <RotateCcwIcon aria-hidden /> Antrekan lagi
    </Button>
  );
}

export function NewCampaignDialog({ counts }: { counts: Record<string, number> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", segment: "lama", templateKey: "campaign_general" });
  const { pending, run } = useAction();
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon aria-hidden /> Kampanye baru
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Kampanye baru</DialogTitle>
            <DialogDescription>Penerima diambil dari segmen saat ini. Pesan dikirim satu per satu lewat WhatsApp, progresnya tersimpan.</DialogDescription>
          </DialogHeader>
          <form
            id="campaign-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => createCampaign(form),
                (d) => `Kampanye dibuat untuk ${d.recipients} pelanggan.`,
                (d) => {
                  setOpen(false);
                  router.push(`/admin/kampanye/${d.id}`);
                },
              );
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="cmp-name">Nama</FieldLabel>
                <Input id="cmp-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Mis. Ajak servis Desember" />
              </Field>
              <Field>
                <FieldLabel htmlFor="cmp-segment">Segmen</FieldLabel>
                <NativeSelect id="cmp-segment" value={form.segment} onChange={(e) => setForm((f) => ({ ...f, segment: e.target.value }))}>
                  {SEGMENTS.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label} ({counts[s.key] ?? 0})
                    </option>
                  ))}
                </NativeSelect>
                <FieldDescription>{SEGMENTS.find((s) => s.key === form.segment)?.description}. Pelanggan yang tidak mau dikirimi WA dilewati.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="cmp-template">Template pesan</FieldLabel>
                <NativeSelect id="cmp-template" value={form.templateKey} onChange={(e) => setForm((f) => ({ ...f, templateKey: e.target.value }))}>
                  {(["campaign_general", "service_due", "customer_card"] as const).map((k) => (
                    <option key={k} value={k}>
                      {WA_TEMPLATES[k].label}
                    </option>
                  ))}
                </NativeSelect>
                <FieldDescription className="whitespace-pre-line">{WA_TEMPLATES[form.templateKey as "campaign_general"].text}</FieldDescription>
              </Field>
            </FieldGroup>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="campaign-form" disabled={pending}>
              {pending ? <Spinner /> : null}
              Buat kampanye
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function RecipientActions({ campaignId, customerId, name, templateKey, status }: { campaignId: string; customerId: string; name: string; templateKey: string; status: "QUEUED" | "SENT" | "SKIPPED" }) {
  const { pending, run } = useAction();
  if (status !== "QUEUED") {
    return (
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => setRecipientStatus({ campaignId, customerId, status: "QUEUED" }), "Dikembalikan ke antrean.")}>
        <RotateCcwIcon aria-hidden /> Antrekan lagi
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap gap-1">
      <WaButton target={{ templateKey: templateKey as WaTarget["templateKey"], entity: "campaign", entityId: `${campaignId}:${customerId}` }} title={`Kampanye · ${name}`} />
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => setRecipientStatus({ campaignId, customerId, status: "SKIPPED" }), "Dilewati.")}>
        <SkipForwardIcon aria-hidden /> Lewati
      </Button>
    </div>
  );
}

export function ModerateButtons({ id, status, allowPublish }: { id: string; status: "PENDING" | "PUBLISHED" | "HIDDEN"; allowPublish: boolean }) {
  const { pending, run } = useAction();
  return (
    <div className="flex flex-wrap gap-1">
      {status !== "PUBLISHED" ? (
        <Button size="sm" disabled={pending || !allowPublish} title={allowPublish ? undefined : "Pelanggan tidak mengizinkan tampil di website"} onClick={() => run(() => moderateReview({ id, action: "publish" }), "Ulasan tayang di website.")}>
          <EyeIcon aria-hidden /> Tayangkan
        </Button>
      ) : null}
      {status !== "HIDDEN" ? (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => moderateReview({ id, action: "hide" }), "Ulasan disembunyikan.")}>
          <EyeOffIcon aria-hidden /> Sembunyikan
        </Button>
      ) : null}
    </div>
  );
}
