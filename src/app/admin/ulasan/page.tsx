import { MessageSquareQuoteIcon, StarIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ModerateButtons } from "@/components/admin/crm/crm-actions";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDateShort } from "@/lib/date";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { listReviewsForModeration } from "@/modules/crm/queries";

export const metadata: Metadata = { title: "Ulasan" };

const TABS = [
  { key: "PENDING", label: "Menunggu" },
  { key: "PUBLISHED", label: "Tayang" },
  { key: "HIDDEN", label: "Disembunyikan" },
] as const;
type Status = (typeof TABS)[number]["key"];
type Props = { searchParams: Promise<{ tab?: string }> };

export default async function ReviewsPage({ searchParams }: Props) {
  const user = await requireUser("/admin/ulasan");
  if (!can(user.role, "review.moderate")) return <Forbidden description="Moderasi ulasan untuk Pemilik dan Admin." />;
  const params = await searchParams;
  const status: Status = TABS.some((t) => t.key === params.tab) ? (params.tab as Status) : "PENDING";
  const rows = await listReviewsForModeration(user, status);

  return (
    <div className="space-y-5">
      <PageHeader title="Ulasan" description="Ulasan baru masuk ke sini dulu. Hanya yang kamu tayangkan yang muncul di website." />
      <nav aria-label="Tab" className="flex w-fit gap-1 rounded-md border bg-card p-0.5 text-sm">
        {TABS.map((t) => (
          <Link key={t.key} href={`/admin/ulasan?tab=${t.key}`} aria-current={status === t.key ? "page" : undefined} className={cn("rounded px-3 py-1", status === t.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
            {t.label}
          </Link>
        ))}
      </nav>
      {rows.length === 50 ? <p className="text-[12px] text-muted-foreground">Menampilkan 50 terbaru.</p> : null}
      {rows.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MessageSquareQuoteIcon />
            </EmptyMedia>
            <EmptyTitle>{status === "PENDING" ? "Tidak ada ulasan yang menunggu" : "Belum ada ulasan di sini"}</EmptyTitle>
            <EmptyDescription>Link ulasan dikirim bersama pesan tindak lanjut, 3 hari setelah mobil diambil.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 rounded-md border bg-card p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex text-attention" aria-label={`Rating ${r.rating} dari 5`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <StarIcon key={i} className={cn("size-4", i < (r.rating ?? 0) ? "fill-current" : "text-muted-foreground/40")} aria-hidden />
                  ))}
                </span>
                {r.allowPublish ? null : <StatusChip tone="neutral">Tidak boleh tayang</StatusChip>}
                <span className="ml-auto text-[12px] text-muted-foreground tabular">{r.submittedAt ? formatDateShort(r.submittedAt) : ""}</span>
              </div>
              <p className={cn("whitespace-pre-line", !r.comment && "text-muted-foreground italic")}>{r.comment || "Tanpa komentar"}</p>
              <div className="mt-auto flex flex-wrap items-center gap-2 border-t pt-3">
                <Link href={`/admin/pelanggan/${r.customer.id}`} className="font-medium hover:underline">
                  {r.customer.name}
                </Link>
                {r.workOrder ? <PlateChip plate={r.workOrder.vehicle.plate} /> : null}
                {r.status === "PUBLISHED" && r.publishedName ? <span className="text-[12px] text-muted-foreground">tampil sebagai {r.publishedName}</span> : null}
                <span className="ml-auto">
                  <ModerateButtons id={r.id} status={r.status as Status} allowPublish={r.allowPublish} />
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
