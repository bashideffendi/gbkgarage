import { BuildingIcon, ClockIcon, LandmarkIcon, MessageSquareTextIcon, SlidersHorizontalIcon, UsersIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import {
  BankForm,
  BusinessForm,
  CreateUserDialog,
  GenerationsForm,
  SampleDoneButton,
  ScheduleForm,
  UserRowActions,
  WaTemplateEditor,
} from "@/components/admin/settings/settings-forms";
import { Forbidden } from "@/components/admin/forbidden";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDateShort } from "@/lib/date";
import { ROLE_LABEL, SAMPLE_FLAG_LABEL } from "@/lib/labels";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { DEFAULT_LOYALTY } from "@/modules/loyalty/service";
import { mediaUrl } from "@/modules/media/service";
import { WA_TEMPLATE_KEYS, WA_TEMPLATES, waTemplateOverridesSchema } from "@/modules/notify/templates";
import { getSampleFlags, getSetting, listUsers } from "@/modules/settings/queries";
import { SETTING_KEYS, bankSchema, businessProfileSchema, generationsSchema, scheduleSchema, type Schedule } from "@/modules/settings/schema";

export const metadata: Metadata = { title: "Pengaturan" };

type Tab = "profil" | "jadwal" | "pembayaran" | "template" | "pengguna" | "lainnya";
type Props = { searchParams: Promise<{ t?: string }> };

const EMPTY_SCHEDULE: Schedule = {
  days: Array.from({ length: 7 }, (_, i) => (i === 0 ? { open: null, close: null, breaks: [] } : { open: "08:00", close: "17:00", breaks: [] })),
  slotMinutes: 60,
  capacityPerSlot: 2,
  minLeadMinutes: 120,
  maxDaysAhead: 30,
};

/** Kelompok contoh tanpa form sendiri: ditandai selesai manual oleh Pemilik. */
const MANUAL_FLAGS = ["catalog", "brand", "content"] as const;

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border bg-card p-4 sm:p-5">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

export default async function SettingsPage({ searchParams }: Props) {
  const user = await requireUser("/admin/pengaturan");
  if (!can(user.role, "settings.business")) return <Forbidden description="Pengaturan hanya untuk Pemilik dan Admin." />;
  const sensitive = can(user.role, "settings.sensitive");
  const manageUsers = can(user.role, "users.manage");
  const params = await searchParams;

  const tabs: Array<{ key: Tab; label: string; icon: React.ReactNode }> = [
    { key: "profil", label: "Profil", icon: <BuildingIcon aria-hidden className="size-4" /> },
    { key: "jadwal", label: "Jam buka", icon: <ClockIcon aria-hidden className="size-4" /> },
    ...(sensitive ? [{ key: "pembayaran" as const, label: "Pembayaran", icon: <LandmarkIcon aria-hidden className="size-4" /> }] : []),
    { key: "template", label: "Template WA", icon: <MessageSquareTextIcon aria-hidden className="size-4" /> },
    ...(manageUsers ? [{ key: "pengguna" as const, label: "Pengguna", icon: <UsersIcon aria-hidden className="size-4" /> }] : []),
    { key: "lainnya", label: "Lainnya", icon: <SlidersHorizontalIcon aria-hidden className="size-4" /> },
  ];
  const tab: Tab = tabs.some((t) => t.key === params.t) ? (params.t as Tab) : "profil";
  const flags = await getSampleFlags();

  return (
    <div className="space-y-5">
      <PageHeader title="Pengaturan" description="Data bengkel yang tampil di website, jadwal booking, pembayaran, dan akun tim." />
      <nav aria-label="Tab" className="flex w-fit max-w-full flex-wrap gap-1 rounded-md border bg-card p-0.5 text-sm">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`/admin/pengaturan?t=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn("inline-flex items-center gap-1.5 rounded px-3 py-1", tab === t.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {t.icon}
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "profil" ? <ProfileTab sampleWa={flags.includes("waNumber")} /> : null}
      {tab === "jadwal" ? <ScheduleTab sample={flags.includes("schedule")} /> : null}
      {tab === "pembayaran" && sensitive ? <PaymentTab sample={flags.includes("bank")} /> : null}
      {tab === "template" ? <TemplateTab /> : null}
      {tab === "pengguna" && manageUsers ? <UsersTab user={user} /> : null}
      {tab === "lainnya" ? <OtherTab flags={flags} canMark={sensitive} /> : null}
    </div>
  );
}

function SampleNote({ show, what }: { show: boolean; what: string }) {
  if (!show) return null;
  return <p className="rounded-md bg-attention-subtle px-3 py-2 text-[13px] text-attention">Masih data contoh. Simpan {what} yang asli untuk menghapus penanda contoh.</p>;
}

async function ProfileTab({ sampleWa }: { sampleWa: boolean }) {
  const business = await getSetting(SETTING_KEYS.business, businessProfileSchema);
  return (
    <Section title="Profil bengkel" description="Tampil di website, nota, dan pesan WA.">
      <SampleNote show={sampleWa} what="nomor WhatsApp" />
      <BusinessForm initial={business} />
    </Section>
  );
}

async function ScheduleTab({ sample }: { sample: boolean }) {
  const schedule = await getSetting(SETTING_KEYS.schedule, scheduleSchema);
  return (
    <Section title="Jam buka & slot booking" description="Slot booking online dihitung dari jam buka, istirahat, durasi slot, dan kapasitas. Booking yang sudah ada tidak berubah.">
      <SampleNote show={sample} what="jam buka" />
      <ScheduleForm initial={schedule ?? EMPTY_SCHEDULE} />
    </Section>
  );
}

async function PaymentTab({ sample }: { sample: boolean }) {
  const bank = await getSetting(SETTING_KEYS.bank, bankSchema);
  return (
    <Section title="Rekening & QRIS" description="Ditampilkan di halaman bayar pelanggan (/s dan /o). Pelanggan mengunggah bukti bayar setelah transfer.">
      <SampleNote show={sample} what="rekening" />
      <BankForm initial={bank} qrisUrl={bank?.qrisMediaKey ? mediaUrl(bank.qrisMediaKey) : null} />
    </Section>
  );
}

async function TemplateTab() {
  const overrides = await getSetting(SETTING_KEYS.waTemplates, waTemplateOverridesSchema);
  return (
    <Section title="Template pesan WhatsApp" description="Teks yang disiapkan saat tim menekan tombol WA. Variabel dalam kurung kurawal diisi otomatis.">
      <div className="space-y-3">
        {WA_TEMPLATE_KEYS.map((key) => (
          <WaTemplateEditor key={key} templateKey={key} label={WA_TEMPLATES[key].label} vars={WA_TEMPLATES[key].vars} defaultText={WA_TEMPLATES[key].text} current={overrides?.[key] ?? WA_TEMPLATES[key].text} />
        ))}
      </div>
    </Section>
  );
}

async function UsersTab({ user }: { user: Awaited<ReturnType<typeof requireUser>> }) {
  const users = await listUsers(user);
  return (
    <Section title="Akun tim" description="Akun nonaktif tidak bisa masuk, tapi riwayat kerjanya tetap tersimpan.">
      <div className="flex justify-end">
        <CreateUserDialog />
      </div>
      <ul className="divide-y rounded-md border">
        {users.map((u) => (
          <li key={u.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3", !u.active && "opacity-60")}>
            <div className="min-w-0 flex-1 basis-full sm:basis-auto">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {u.name}
                {u.id === user.id ? <span className="text-[12px] font-normal text-muted-foreground">(kamu)</span> : null}
                {!u.active ? <StatusChip tone="neutral">Nonaktif</StatusChip> : u.mustChangePassword ? <StatusChip tone="attention">Belum ganti sandi</StatusChip> : null}
              </p>
              <p className="truncate text-sm text-muted-foreground">
                {u.email}
                {u.employee ? ` · karyawan: ${u.employee.name}` : ""}
                {u.sessions[0] ? ` · aktif ${formatDateShort(u.sessions[0].updatedAt)}` : " · belum pernah masuk"}
              </p>
            </div>
            {u.id === user.id ? (
              <span className="text-sm text-muted-foreground">{ROLE_LABEL[u.role]}</span>
            ) : (
              <UserRowActions id={u.id} name={u.name} role={u.role} active={u.active} />
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

async function OtherTab({ flags, canMark }: { flags: string[]; canMark: boolean }) {
  const generations = await getSetting(SETTING_KEYS.generations, generationsSchema);
  const pending = MANUAL_FLAGS.filter((f) => flags.includes(f));
  return (
    <div className="space-y-5">
      <Section title="Generasi Sirion" description="Pilihan generasi di form kendaraan, booking, dan kecocokan sparepart. Kode yang sudah dipakai kendaraan tidak bisa dihapus.">
        <GenerationsForm initial={generations ?? []} />
      </Section>
      <Section title="Poin loyalti" description="Aturan poin saat ini (belum bisa diubah dari aplikasi; lihat DECISIONS D57).">
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-md border p-3">
            <dt className="text-muted-foreground">Dapat poin</dt>
            <dd className="font-medium">1 poin per {formatRupiah(DEFAULT_LOYALTY.earnPer)}</dd>
          </div>
          <div className="rounded-md border p-3">
            <dt className="text-muted-foreground">Nilai tukar</dt>
            <dd className="font-medium">1 poin = {formatRupiah(DEFAULT_LOYALTY.pointValue)}</dd>
          </div>
          <div className="rounded-md border p-3">
            <dt className="text-muted-foreground">Tukar maksimal</dt>
            <dd className="font-medium">{Math.round(DEFAULT_LOYALTY.maxRedeemRatio * 100)}% total nota</dd>
          </div>
        </dl>
      </Section>
      {pending.length > 0 ? (
        <Section title="Data contoh lainnya" description="Kelompok ini tidak punya form di Pengaturan. Tandai setelah isinya diganti dengan yang asli.">
          <ul className="divide-y rounded-md border">
            {pending.map((f) => (
              <li key={f} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>
                  <span className="font-medium capitalize">{SAMPLE_FLAG_LABEL[f]}</span>
                  {f === "catalog" ? <span className="text-muted-foreground"> · ubah di Katalog → Jasa</span> : null}
                </span>
                {canMark ? <SampleDoneButton flag={f} label={SAMPLE_FLAG_LABEL[f]} /> : <span className="text-muted-foreground">Hanya Pemilik</span>}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}
