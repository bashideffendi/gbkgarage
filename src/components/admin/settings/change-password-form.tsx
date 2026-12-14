"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Err } from "@/components/admin/action-kit";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { changeOwnPassword } from "@/modules/settings/actions";

export function ChangePasswordForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const field = (key: keyof typeof form, label: string, autoComplete: string) => (
    <Field data-invalid={!!errors[key]}>
      <FieldLabel htmlFor={`pw-${key}`}>{label}</FieldLabel>
      <Input
        id={`pw-${key}`}
        type="password"
        autoComplete={autoComplete}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        aria-invalid={!!errors[key]}
      />
      <Err msg={errors[key]} />
    </Field>
  );
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await changeOwnPassword(form);
          if (!res.ok) {
            setErrors(Object.fromEntries(Object.entries(res.fieldErrors ?? {}).map(([k, v]) => [k, v?.[0]])));
            toast.error(res.error);
            return;
          }
          toast.success("Kata sandi baru tersimpan.");
          router.replace("/admin");
          router.refresh();
        });
      }}
    >
      <FieldGroup>
        {field("current", "Kata sandi lama", "current-password")}
        {field("next", "Kata sandi baru", "new-password")}
        {field("confirm", "Ulangi kata sandi baru", "new-password")}
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending ? <Spinner /> : null}
          Simpan kata sandi
        </Button>
      </FieldGroup>
    </form>
  );
}
