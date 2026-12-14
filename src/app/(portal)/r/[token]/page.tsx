import { CheckCircle2Icon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewForm } from "@/components/portal/review-form";
import { Button } from "@/components/ui/button";
import { PlateChip } from "@/components/ui/plate-chip";
import { getReviewByToken } from "@/modules/crm/portal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ulasan servis", robots: { index: false, follow: false } };

type Props = { params: Promise<{ token: string }> };

export default async function ReviewPage({ params }: Props) {
  const { token } = await params;
  const r = await getReviewByToken(token);
  if (!r) notFound();

  return (
    <div className="mx-auto max-w-xl space-y-6 px-4 pt-8 pb-20 sm:px-6 sm:pt-12">
      <header className="space-y-2">
        {r.plate ? <PlateChip plate={r.plate} className="text-[13px]" /> : null}
        <h1 className="text-2xl font-semibold tracking-tight">{r.firstName ? `Halo ${r.firstName}, bagaimana servisnya?` : "Bagaimana servisnya?"}</h1>
        <p className="text-sm text-muted-foreground">Cuma butuh setengah menit. Ulasanmu dibaca langsung oleh pemilik bengkel.</p>
      </header>
      {r.submitted ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-10 text-center">
          <CheckCircle2Icon className="size-10 text-ok" aria-hidden />
          <h2 className="text-lg font-semibold">Ulasanmu sudah kami terima</h2>
          <p className="text-sm text-muted-foreground">Terima kasih sudah servis di GBK Garage.</p>
          <Button asChild variant="outline">
            <Link href="/ulasan">Lihat ulasan pelanggan lain</Link>
          </Button>
        </div>
      ) : (
        <ReviewForm token={token} />
      )}
    </div>
  );
}
