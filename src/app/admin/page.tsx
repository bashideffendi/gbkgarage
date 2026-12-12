import { CalendarDaysIcon } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { formatDate } from "@/lib/date";
import { requireUser } from "@/lib/session";
import { getTodaySummary } from "@/modules/crm/queries";

export const metadata: Metadata = { title: "Hari Ini" };

export default async function TodayPage() {
  const user = await requireUser("/admin");
  const summary = await getTodaySummary(user);

  return (
    <div className="space-y-6">
      <PageHeader title="Hari Ini" description={formatDate(new Date())} />

      {summary ? (
        <dl className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Stat label="Pelanggan" value={summary.customers} />
          <Stat label="Kendaraan" value={summary.vehicles} />
        </dl>
      ) : null}

      <section aria-labelledby="booking-heading" className="space-y-2">
        <h2 id="booking-heading" className="text-sm font-medium">
          Booking hari ini
        </h2>
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarDaysIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada booking untuk hari ini.</EmptyTitle>
            <EmptyDescription>Booking online dan perintah kerja akan tampil di sini setelah fiturnya aktif.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border bg-card px-4 py-3">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="tabular mt-1 text-right text-xl font-semibold">{value.toLocaleString("id-ID")}</dd>
    </div>
  );
}
