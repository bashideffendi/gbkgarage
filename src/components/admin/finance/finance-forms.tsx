"use client";

import { ArrowLeftRightIcon, PencilIcon, PlusIcon, ScaleIcon, Undo2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import type { ActionResult } from "@/lib/action";
import { formatRupiah } from "@/lib/money";
import { adjustAccountBalance, createExpense, saveCashAccount, saveExpenseCategory, transferBetweenAccounts, voidExpense } from "@/modules/finance/actions";

// Form keuangan OWNER: pengeluaran, batal pengeluaran, transfer, akun, penyesuaian saldo, kategori.

type Opt = { id: string; name: string };
type Errors = Record<string, string | undefined>;

function useSubmit(onDone: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Errors>({});
  function run<T>(call: () => Promise<ActionResult<T>>, success: string | ((r: T) => string)) {
    start(async () => {
      const res = await call();
      if (!res.ok) {
        setErrors(Object.fromEntries(Object.entries(res.fieldErrors ?? {}).map(([k, v]) => [k, v?.[0]])));
        toast.error(res.error);
        return;
      }
      setErrors({});
      toast.success(typeof success === "function" ? success(res.data) : success);
      onDone();
      router.refresh();
    });
  }
  return { pending, errors, run };
}

function Err({ msg }: { msg?: string }) {
  return <FieldError errors={msg ? [{ message: msg }] : []} />;
}

function MoneyField({ id, label, value, onChange, error, description }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; description?: string }) {
  const n = Number(value.replace(/[^\d]/g, "") || "0");
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} inputMode="numeric" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" aria-invalid={!!error} />
      <FieldDescription className="tabular">{description ?? (n > 0 ? formatRupiah(n) : "Tulis angka tanpa titik.")}</FieldDescription>
      <Err msg={error} />
    </Field>
  );
}

function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  formId,
  pending,
  submitLabel = "Simpan",
  onSubmit,
  children,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  formId: string;
  pending: boolean;
  submitLabel?: string;
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <form
          id={formId}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <FieldGroup>{children}</FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button type="submit" form={formId} disabled={pending}>
            {pending ? <Spinner /> : null}
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ExpenseDialog({ categories, accounts, today }: { categories: Opt[]; accounts: Opt[]; today: string }) {
  const [open, setOpen] = useState(false);
  const init = () => ({ date: today, categoryId: categories[0]?.id ?? "", accountId: accounts[0]?.id ?? "", amount: "", note: "" });
  const [form, setForm] = useState(init);
  const { pending, errors, run } = useSubmit(() => {
    setOpen(false);
    setForm(init());
  });
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={categories.length === 0 || accounts.length === 0}>
        <PlusIcon aria-hidden /> Catat pengeluaran
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Catat pengeluaran"
        description="Biaya operasional seperti listrik, sewa, atau bahan habis pakai. Pembelian stok dicatat di menu Pembelian."
        formId="expense-form"
        pending={pending}
        onSubmit={() => run(() => createExpense(form), "Pengeluaran dicatat.")}
      >
        <MoneyField id="exp-amount" label="Jumlah" value={form.amount} onChange={(amount) => setForm((f) => ({ ...f, amount }))} error={errors.amount} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.categoryId}>
            <FieldLabel htmlFor="exp-cat">Kategori</FieldLabel>
            <NativeSelect id="exp-cat" value={form.categoryId} onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
            <Err msg={errors.categoryId} />
          </Field>
          <Field data-invalid={!!errors.accountId}>
            <FieldLabel htmlFor="exp-acc">Dibayar dari</FieldLabel>
            <NativeSelect id="exp-acc" value={form.accountId} onChange={(e) => setForm((f) => ({ ...f, accountId: e.target.value }))}>
              {accounts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
            <Err msg={errors.accountId} />
          </Field>
        </div>
        <Field data-invalid={!!errors.date}>
          <FieldLabel htmlFor="exp-date">Tanggal</FieldLabel>
          <Input id="exp-date" type="date" max={today} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
          <Err msg={errors.date} />
        </Field>
        <Field>
          <FieldLabel htmlFor="exp-note">Catatan</FieldLabel>
          <Input id="exp-note" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="Mis. token listrik Desember" />
        </Field>
      </FormDialog>
    </>
  );
}

export function VoidExpenseButton({ expenseId, label }: { expenseId: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { pending, errors, run } = useSubmit(() => setOpen(false));
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={`Batalkan ${label}`} onClick={() => setOpen(true)}>
        <Undo2Icon aria-hidden />
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Batalkan pengeluaran?"
        description={`${label}. Uangnya dikembalikan ke akun asal; catatan tetap tersimpan untuk jejak audit.`}
        formId={`void-${expenseId}`}
        pending={pending}
        submitLabel="Batalkan pengeluaran"
        onSubmit={() => run(() => voidExpense({ expenseId, reason }), "Pengeluaran dibatalkan.")}
      >
        <Field data-invalid={!!errors.reason}>
          <FieldLabel htmlFor={`void-reason-${expenseId}`}>Alasan</FieldLabel>
          <Input id={`void-reason-${expenseId}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Mis. salah input jumlah" />
          <Err msg={errors.reason} />
        </Field>
      </FormDialog>
    </>
  );
}

export function TransferDialog({ accounts, today }: { accounts: Array<Opt & { balance: number }>; today: string }) {
  const [open, setOpen] = useState(false);
  const init = () => ({ fromId: accounts[0]?.id ?? "", toId: accounts[1]?.id ?? "", amount: "", date: today, note: "" });
  const [form, setForm] = useState(init);
  const { pending, errors, run } = useSubmit(() => {
    setOpen(false);
    setForm(init());
  });
  const from = accounts.find((a) => a.id === form.fromId);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} disabled={accounts.length < 2}>
        <ArrowLeftRightIcon aria-hidden /> Transfer
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Transfer antar akun"
        description="Mis. setor uang tunai kasir ke rekening bank. Tidak memengaruhi laba."
        formId="transfer-form"
        pending={pending}
        submitLabel="Transfer"
        onSubmit={() => run(() => transferBetweenAccounts(form), "Transfer dicatat.")}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="trf-from">Dari</FieldLabel>
            <NativeSelect id="trf-from" value={form.fromId} onChange={(e) => setForm((f) => ({ ...f, fromId: e.target.value }))}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
            {from ? <FieldDescription className="tabular">Saldo {formatRupiah(from.balance)}</FieldDescription> : null}
          </Field>
          <Field data-invalid={!!errors.toId}>
            <FieldLabel htmlFor="trf-to">Ke</FieldLabel>
            <NativeSelect id="trf-to" value={form.toId} onChange={(e) => setForm((f) => ({ ...f, toId: e.target.value }))}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
            <Err msg={errors.toId} />
          </Field>
        </div>
        <MoneyField id="trf-amount" label="Jumlah" value={form.amount} onChange={(amount) => setForm((f) => ({ ...f, amount }))} error={errors.amount} />
        <Field data-invalid={!!errors.date}>
          <FieldLabel htmlFor="trf-date">Tanggal</FieldLabel>
          <Input id="trf-date" type="date" max={today} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
          <Err msg={errors.date} />
        </Field>
        <Field>
          <FieldLabel htmlFor="trf-note">Catatan</FieldLabel>
          <Input id="trf-note" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="Mis. setor kas harian" />
        </Field>
      </FormDialog>
    </>
  );
}

type AccountValue = { id: string; name: string; kind: "CASH" | "BANK"; accountNumber: string | null; active: boolean };

export function AccountDialog({ account }: { account?: AccountValue }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => ({ name: account?.name ?? "", kind: account?.kind ?? ("BANK" as "CASH" | "BANK"), accountNumber: account?.accountNumber ?? "", active: account?.active ?? true }));
  const { pending, errors, run } = useSubmit(() => setOpen(false));
  return (
    <>
      {account ? (
        <Button variant="ghost" size="icon" aria-label={`Ubah ${account.name}`} onClick={() => setOpen(true)}>
          <PencilIcon aria-hidden />
        </Button>
      ) : (
        <Button variant="outline" onClick={() => setOpen(true)}>
          <PlusIcon aria-hidden /> Akun baru
        </Button>
      )}
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={account ? "Ubah akun" : "Akun kas baru"}
        description="Laci tunai, rekening bank, atau e-wallet tempat uang bengkel disimpan."
        formId={`account-form-${account?.id ?? "new"}`}
        pending={pending}
        onSubmit={() => run(() => saveCashAccount({ id: account?.id, ...form }), account ? "Akun diperbarui." : "Akun ditambahkan.")}
      >
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor={`acc-name-${account?.id ?? "new"}`}>Nama</FieldLabel>
          <Input id={`acc-name-${account?.id ?? "new"}`} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Mis. BCA Bengkel" />
          <Err msg={errors.name} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor={`acc-kind-${account?.id ?? "new"}`}>Jenis</FieldLabel>
            <NativeSelect id={`acc-kind-${account?.id ?? "new"}`} value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as "CASH" | "BANK" }))}>
              <option value="CASH">Tunai</option>
              <option value="BANK">Bank / e-wallet</option>
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor={`acc-no-${account?.id ?? "new"}`}>Nomor rekening</FieldLabel>
            <Input id={`acc-no-${account?.id ?? "new"}`} value={form.accountNumber} onChange={(e) => setForm((f) => ({ ...f, accountNumber: e.target.value }))} />
          </Field>
        </div>
        {account ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
            Masih dipakai
          </label>
        ) : null}
      </FormDialog>
    </>
  );
}

export function AdjustBalanceDialog({ account }: { account: { id: string; name: string; balance: number } }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ actual: "", note: "" });
  const { pending, errors, run } = useSubmit(() => {
    setOpen(false);
    setForm({ actual: "", note: "" });
  });
  const actual = Number(form.actual.replace(/[^\d]/g, "") || "0");
  const diff = form.actual ? actual - account.balance : 0;
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={`Sesuaikan saldo ${account.name}`} onClick={() => setOpen(true)}>
        <ScaleIcon aria-hidden />
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={`Sesuaikan saldo ${account.name}`}
        description={`Saldo di aplikasi ${formatRupiah(account.balance)}. Isi saldo sebenarnya (hasil hitung uang atau cek rekening).`}
        formId={`adjust-${account.id}`}
        pending={pending}
        onSubmit={() => run(() => adjustAccountBalance({ accountId: account.id, ...form }), (r) => `Saldo disesuaikan ${r.diff > 0 ? "+" : "−"}${formatRupiah(Math.abs(r.diff))}.`)}
      >
        <MoneyField
          id={`adj-actual-${account.id}`}
          label="Saldo sebenarnya"
          value={form.actual}
          onChange={(v) => setForm((f) => ({ ...f, actual: v }))}
          error={errors.actual}
          description={form.actual ? `Selisih ${diff >= 0 ? "+" : "−"}${formatRupiah(Math.abs(diff))}` : undefined}
        />
        <Field data-invalid={!!errors.note}>
          <FieldLabel htmlFor={`adj-note-${account.id}`}>Alasan</FieldLabel>
          <Input id={`adj-note-${account.id}`} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="Mis. saldo awal, selisih hitung kas" />
          <Err msg={errors.note} />
        </Field>
      </FormDialog>
    </>
  );
}

export function CategoryDialog({ category }: { category?: { id: string; name: string; active: boolean } }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: category?.name ?? "", active: category?.active ?? true });
  const { pending, errors, run } = useSubmit(() => {
    setOpen(false);
    if (!category) setForm({ name: "", active: true });
  });
  return (
    <>
      {category ? (
        <Button variant="ghost" size="icon" aria-label={`Ubah kategori ${category.name}`} onClick={() => setOpen(true)}>
          <PencilIcon aria-hidden />
        </Button>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <PlusIcon aria-hidden /> Kategori
        </Button>
      )}
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={category ? "Ubah kategori" : "Kategori pengeluaran baru"}
        formId={`cat-form-${category?.id ?? "new"}`}
        pending={pending}
        onSubmit={() => run(() => saveExpenseCategory({ id: category?.id, ...form }), "Kategori disimpan.")}
      >
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor={`cat-name-${category?.id ?? "new"}`}>Nama</FieldLabel>
          <Input id={`cat-name-${category?.id ?? "new"}`} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Mis. Listrik & air" />
          <Err msg={errors.name} />
        </Field>
        {category ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
            Masih dipakai
          </label>
        ) : null}
      </FormDialog>
    </>
  );
}
