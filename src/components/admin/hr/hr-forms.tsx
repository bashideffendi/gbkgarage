"use client";

import { BanknoteIcon, Calculator, LogInIcon, LogOutIcon, PencilIcon, PlusIcon, Trash2Icon, UserPlusIcon } from "lucide-react";
import { useState } from "react";
import { ConfirmButton, Err, FormDialog, MoneyField, useAction, useSubmit } from "@/components/admin/action-kit";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { formatRupiah } from "@/lib/money";
import { clock, createAdvance, deletePayroll, draftPayrolls, editAttendance, payPayroll, saveEmployee, updatePayroll } from "@/modules/hr/actions";
import { ATTENDANCE_STATUS_LABEL, type AttendanceStatus } from "@/modules/hr/service";

type Opt = { id: string; name: string };

/** Tombol besar Masuk/Pulang untuk HP (target sentuh ≥ 44 px). */
export function ClockButtons({ checkedIn, checkedOut }: { checkedIn: boolean; checkedOut: boolean }) {
  const { pending, run } = useAction();
  if (checkedOut) return null;
  return checkedIn ? (
    <Button size="lg" variant="outline" className="h-12 min-w-36" disabled={pending} onClick={() => run(() => clock({ action: "out" }), "Absen pulang tercatat. Hati-hati di jalan.")}>
      {pending ? <Spinner /> : <LogOutIcon aria-hidden />} Pulang
    </Button>
  ) : (
    <Button size="lg" className="h-12 min-w-36" disabled={pending} onClick={() => run(() => clock({ action: "in" }), "Absen masuk tercatat. Selamat bekerja!")}>
      {pending ? <Spinner /> : <LogInIcon aria-hidden />} Masuk
    </Button>
  );
}

export function AttendanceDialog({
  employee,
  date,
  record,
}: {
  employee: Opt;
  date: string;
  record: { status: AttendanceStatus; checkIn: string; checkOut: string; note: string | null } | null;
}) {
  const [open, setOpen] = useState(false);
  const init = () => ({ status: record?.status ?? ("PRESENT" as AttendanceStatus), checkIn: record?.checkIn ?? "", checkOut: record?.checkOut ?? "", note: "" });
  const [form, setForm] = useState(init);
  const { pending, errors, run } = useSubmit(() => setOpen(false));
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          setForm(init());
          setOpen(true);
        }}
        aria-label={`Koreksi absensi ${employee.name}`}
      >
        <PencilIcon aria-hidden /> Koreksi
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={`Absensi ${employee.name}`}
        description="Koreksi tercatat di audit log beserta alasannya."
        formId="att-form"
        pending={pending}
        onSubmit={() => run(() => editAttendance({ employeeId: employee.id, date, ...form }), "Absensi diperbarui.")}
      >
        <Field>
          <FieldLabel htmlFor="att-status">Status</FieldLabel>
          <NativeSelect id="att-status" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as AttendanceStatus }))}>
            {(Object.keys(ATTENDANCE_STATUS_LABEL) as AttendanceStatus[]).map((s) => (
              <option key={s} value={s}>
                {ATTENDANCE_STATUS_LABEL[s]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {form.status === "PRESENT" ? (
          <div className="grid grid-cols-2 gap-4">
            <Field data-invalid={!!errors.checkIn}>
              <FieldLabel htmlFor="att-in">Masuk</FieldLabel>
              <Input id="att-in" type="time" value={form.checkIn} onChange={(e) => setForm((f) => ({ ...f, checkIn: e.target.value }))} />
              <Err msg={errors.checkIn} />
            </Field>
            <Field data-invalid={!!errors.checkOut}>
              <FieldLabel htmlFor="att-out">Pulang</FieldLabel>
              <Input id="att-out" type="time" value={form.checkOut} onChange={(e) => setForm((f) => ({ ...f, checkOut: e.target.value }))} />
              <Err msg={errors.checkOut} />
            </Field>
          </div>
        ) : null}
        <Field data-invalid={!!errors.note}>
          <FieldLabel htmlFor="att-note">Alasan koreksi</FieldLabel>
          <Input id="att-note" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder={record?.note ?? "Mis. lupa absen, izin sakit"} />
          <Err msg={errors.note} />
        </Field>
      </FormDialog>
    </>
  );
}

export type EmployeeValue = { id?: string; name: string; phone: string; position: string; userId: string; baseSalary: string; commissionPct: string; joinedAt: string; active: boolean };

export function EmployeeDialog({ employee, users, today }: { employee?: EmployeeValue; users: Array<Opt & { role: string; taken: boolean }>; today: string }) {
  const [open, setOpen] = useState(false);
  const init = (): EmployeeValue => employee ?? { name: "", phone: "", position: "Mekanik", userId: "", baseSalary: "", commissionPct: "0", joinedAt: today, active: true };
  const [form, setForm] = useState(init);
  const { pending, errors, run } = useSubmit(() => setOpen(false));
  const set = <K extends keyof EmployeeValue>(k: K, v: EmployeeValue[K]) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <>
      {employee ? (
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)} aria-label={`Ubah ${employee.name}`}>
          <PencilIcon aria-hidden /> Ubah
        </Button>
      ) : (
        <Button
          onClick={() => {
            setForm(init());
            setOpen(true);
          }}
        >
          <UserPlusIcon aria-hidden /> Tambah Karyawan
        </Button>
      )}
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={employee ? "Ubah karyawan" : "Tambah karyawan"}
        formId="emp-form"
        pending={pending}
        onSubmit={() => run(() => saveEmployee(form), "Data karyawan disimpan.")}
      >
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="emp-name">Nama</FieldLabel>
          <Input id="emp-name" value={form.name} onChange={(e) => set("name", e.target.value)} />
          <Err msg={errors.name} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.position}>
            <FieldLabel htmlFor="emp-pos">Jabatan</FieldLabel>
            <Input id="emp-pos" value={form.position} onChange={(e) => set("position", e.target.value)} />
            <Err msg={errors.position} />
          </Field>
          <Field data-invalid={!!errors.phone}>
            <FieldLabel htmlFor="emp-phone">Nomor HP</FieldLabel>
            <Input id="emp-phone" inputMode="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="08…" />
            <Err msg={errors.phone} />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="emp-user">Akun login</FieldLabel>
          <NativeSelect id="emp-user" value={form.userId} onChange={(e) => set("userId", e.target.value)}>
            <option value="">Tidak punya akun</option>
            {users
              .filter((u) => !u.taken || u.id === employee?.userId)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
          </NativeSelect>
          <FieldDescription>Dipakai untuk absen dari HP dan menghitung komisi dari WO yang dikerjakan.</FieldDescription>
        </Field>
        <MoneyField id="emp-salary" label="Gaji pokok per bulan" value={form.baseSalary} onChange={(v) => set("baseSalary", v)} error={errors.baseSalary} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.commissionPct}>
            <FieldLabel htmlFor="emp-comm">Komisi jasa (%)</FieldLabel>
            <Input id="emp-comm" inputMode="decimal" value={form.commissionPct} onChange={(e) => set("commissionPct", e.target.value)} />
            <Err msg={errors.commissionPct} />
          </Field>
          <Field data-invalid={!!errors.joinedAt}>
            <FieldLabel htmlFor="emp-join">Mulai bekerja</FieldLabel>
            <Input id="emp-join" type="date" value={form.joinedAt} onChange={(e) => set("joinedAt", e.target.value)} />
            <Err msg={errors.joinedAt} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} className="size-4 accent-primary" /> Masih bekerja
        </label>
      </FormDialog>
    </>
  );
}

export function AdvanceDialog({ employees, accounts, today }: { employees: Opt[]; accounts: Opt[]; today: string }) {
  const [open, setOpen] = useState(false);
  const init = () => ({ employeeId: employees[0]?.id ?? "", accountId: accounts[0]?.id ?? "", date: today, amount: "", note: "" });
  const [form, setForm] = useState(init);
  const { pending, errors, run } = useSubmit(() => {
    setOpen(false);
    setForm(init());
  });
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={employees.length === 0 || accounts.length === 0}>
        <PlusIcon aria-hidden /> Catat Kasbon
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Catat Kasbon"
        description="Uang keluar dari akun kas sekarang, lalu otomatis memotong gaji di penggajian berikutnya."
        formId="adv-form"
        pending={pending}
        onSubmit={() => run(() => createAdvance(form), "Kasbon dicatat.")}
      >
        <Field>
          <FieldLabel htmlFor="adv-emp">Karyawan</FieldLabel>
          <NativeSelect id="adv-emp" value={form.employeeId} onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <MoneyField id="adv-amount" label="Jumlah" value={form.amount} onChange={(amount) => setForm((f) => ({ ...f, amount }))} error={errors.amount} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="adv-acc">Diambil dari</FieldLabel>
            <NativeSelect id="adv-acc" value={form.accountId} onChange={(e) => setForm((f) => ({ ...f, accountId: e.target.value }))}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field data-invalid={!!errors.date}>
            <FieldLabel htmlFor="adv-date">Tanggal</FieldLabel>
            <Input id="adv-date" type="date" max={today} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
            <Err msg={errors.date} />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="adv-note">Catatan</FieldLabel>
          <Input id="adv-note" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
        </Field>
      </FormDialog>
    </>
  );
}

export function DraftPayrollButton({ month, hasDrafts }: { month: string; hasDrafts: boolean }) {
  const { pending, run } = useAction();
  return (
    <Button variant={hasDrafts ? "outline" : "default"} disabled={pending} onClick={() => run(() => draftPayrolls({ month }), (d) => `${d.created} draf dibuat, ${d.updated} dihitung ulang.`)}>
      {pending ? <Spinner /> : <Calculator aria-hidden />} {hasDrafts ? "Hitung ulang" : "Hitung gaji bulan ini"}
    </Button>
  );
}

export function PayrollBonusDialog({ id, name, bonus, note }: { id: string; name: string; bonus: number; note: string | null }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ bonus: bonus ? String(bonus) : "", note: note ?? "" });
  const { pending, errors, run } = useSubmit(() => setOpen(false));
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} aria-label={`Bonus ${name}`}>
        <PencilIcon aria-hidden /> Bonus
      </Button>
      <FormDialog open={open} onOpenChange={setOpen} title={`Bonus ${name}`} formId="bonus-form" pending={pending} onSubmit={() => run(() => updatePayroll({ id, ...form }), "Gaji dihitung ulang.")}>
        <MoneyField id="bonus" label="Bonus" value={form.bonus} onChange={(v) => setForm((f) => ({ ...f, bonus: v }))} error={errors.bonus} />
        <Field>
          <FieldLabel htmlFor="bonus-note">Catatan di slip</FieldLabel>
          <Input id="bonus-note" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="Mis. bonus target bulan ini" />
        </Field>
      </FormDialog>
    </>
  );
}

export function PayPayrollDialog({ id, name, total, accounts }: { id: string; name: string; total: number; accounts: Opt[] }) {
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const { pending, run } = useSubmit(() => setOpen(false));
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} disabled={accounts.length === 0}>
        <BanknoteIcon aria-hidden /> Bayar
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={`Bayar gaji ${name}`}
        description={`${formatRupiah(total)} dicatat sebagai kas keluar gaji. Setelah dibayar, angka tidak bisa diubah.`}
        formId="pay-form"
        submitLabel="Bayar"
        pending={pending}
        onSubmit={() => run(() => payPayroll({ id, accountId }), "Gaji dibayar.")}
      >
        <Field>
          <FieldLabel htmlFor="pay-acc">Dibayar dari</FieldLabel>
          <NativeSelect id="pay-acc" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </FormDialog>
    </>
  );
}

export function DeletePayrollButton({ id }: { id: string }) {
  const { pending, run } = useAction();
  return (
    <ConfirmButton
      label="Hapus"
      icon={<Trash2Icon aria-hidden />}
      title="Hapus Draf Gaji Ini?"
      description="Kasbon yang terpotong dilepas lagi. Draf bisa dihitung ulang kapan saja."
      confirmLabel="Hapus draf"
      destructive
      pending={pending}
      onConfirm={(close) => run(() => deletePayroll({ id }), "Draf dihapus.", close)}
    />
  );
}
