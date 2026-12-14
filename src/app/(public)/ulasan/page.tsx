import { MessageSquareQuoteIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ReviewCard, Stars } from "@/components/public/reviews";
import { SectionHeading } from "@/components/public/sections";
import { Button } from "@/components/ui/button";
import { listPublishedReviews } from "@/modules/crm/portal";

// ISR; moderateReview memanggil revalidatePath("/ulasan") dan revalidatePath("/").
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Ulasan pelanggan",
  description: "Ulasan asli dari pelanggan GBK Garage Sirioners setelah servis Daihatsu Sirion di Kartasura.",
};

export default async function ReviewsPublicPage() {
  const { items, average, count } = await listPublishedReviews();
  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-12 sm:px-6 sm:py-16">
      <SectionHeading as="h1" id="ulasan-judul" title="Ulasan pelanggan" description="Ulasan dikirim pelanggan lewat link pribadi setelah servis. Kami hanya menampilkan yang diizinkan pelanggannya.">
        {average !== null ? (
          <div className="mt-5 flex items-center gap-3">
            <span className="text-4xl font-semibold tabular">{average.toLocaleString("id-ID", { minimumFractionDigits: 1 })}</span>
            <span>
              <Stars rating={Math.round(average)} />
              <span className="block text-sm text-muted-foreground">dari {count.toLocaleString("id-ID")} ulasan</span>
            </span>
          </div>
        ) : null}
      </SectionHeading>
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-14 text-center">
          <MessageSquareQuoteIcon className="size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">Belum ada ulasan yang tayang</p>
          <p className="max-w-sm text-sm text-muted-foreground">Setelah servis, kamu akan menerima link untuk memberi ulasan lewat WhatsApp.</p>
          <Button asChild className="mt-2">
            <Link href="/booking">Booking servis</Link>
          </Button>
        </div>
      ) : (
        <ul className="columns-1 gap-4 sm:columns-2 lg:columns-3 [&>li]:mb-4 [&>li]:break-inside-avoid">
          {items.map((r) => (
            <li key={r.id}>
              <ReviewCard review={r} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
