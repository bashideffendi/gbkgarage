import { WrenchIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { WalkInSheet } from "@/components/admin/wo/check-in-forms";
import { KanbanBoard } from "@/components/admin/wo/kanban-board";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { shortGenerationLabel } from "@/modules/catalog/compat";
import { getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS, generationsSchema } from "@/modules/settings/schema";
import { getBoard, listMechanics } from "@/modules/workorder/queries";

export const metadata: Metadata = { title: "Bengkel" };

type Props = { searchParams: Promise<{ mekanik?: string; generasi?: string; checkin?: string }> };

export default async function WorkshopPage({ searchParams }: Props) {
  const user = await requireUser("/admin/bengkel");
  const params = await searchParams;
  const canManage = can(user.role, "wo.manage");
  const [cards, mechanics, generations] = await Promise.all([
    getBoard(user, { mechanicId: params.mekanik, generation: params.generasi }),
    listMechanics(),
    getSetting(SETTING_KEYS.generations, generationsSchema),
  ]);
  const gens = generations ?? [];
  const genLabel = new Map(gens.map((g) => [g.code, shortGenerationLabel(g.label)]));
  const filtered = !!(params.mekanik || params.generasi);
  const href = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const next = { mekanik: params.mekanik, generasi: params.generasi, ...patch };
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    const s = q.toString();
    return `/admin/bengkel${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bengkel"
        description={user.role === "MEKANIK" ? "WO yang ditugaskan ke kamu. Geser kartu untuk pindah status." : "Papan WO aktif. Geser kartu atau buka kartu untuk pindah status."}
        action={canManage ? <WalkInSheet key={params.checkin ?? "x"} mechanics={mechanics} generations={gens} openInitially={params.checkin === "1"} /> : null}
      />

      {canManage ? (
        <nav aria-label="Filter papan" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <FilterGroup label="Mekanik">
            <FilterLink href={href({ mekanik: undefined })} active={!params.mekanik}>
              Semua
            </FilterLink>
            {mechanics.map((m) => (
              <FilterLink key={m.id} href={href({ mekanik: m.id })} active={params.mekanik === m.id}>
                {m.name}
              </FilterLink>
            ))}
          </FilterGroup>
          <FilterGroup label="Generasi">
            <FilterLink href={href({ generasi: undefined })} active={!params.generasi}>
              Semua
            </FilterLink>
            {gens.map((g) => (
              <FilterLink key={g.code} href={href({ generasi: g.code })} active={params.generasi === g.code}>
                {shortGenerationLabel(g.label)}
              </FilterLink>
            ))}
          </FilterGroup>
        </nav>
      ) : null}

      {cards.length === 0 && !filtered ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <WrenchIcon />
            </EmptyMedia>
            <EmptyTitle>{user.role === "MEKANIK" ? "Belum ada WO untuk kamu." : "Belum ada mobil di bengkel."}</EmptyTitle>
            <EmptyDescription>
              {canManage ? (
                <>
                  Check-in mobil dengan booking dari halaman <Link href="/admin/booking">Booking</Link>, atau pakai tombol Check-in untuk mobil yang datang langsung.
                </>
              ) : (
                "WO yang ditugaskan admin akan muncul di sini dan di Mode mekanik."
              )}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <KanbanBoard
          role={user.role}
          userId={user.id}
          now={new Date().toISOString()}
          cards={cards.map((c) => ({
            ...c,
            statusAt: c.statusAt.toISOString(),
            promisedAt: c.promisedAt?.toISOString() ?? null,
            generationLabel: genLabel.get(c.generation) ?? (c.generation === "LAINNYA" ? "Generasi belum diisi" : c.generation),
          }))}
        />
      )}
    </div>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="mr-1 text-[13px] text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

function FilterLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn("rounded-full border px-2.5 py-0.5 text-[13px] transition-colors hover:border-foreground/30", active ? "border-foreground bg-foreground text-background" : "bg-card")}
    >
      {children}
    </Link>
  );
}
