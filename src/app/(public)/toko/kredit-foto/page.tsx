import type { Metadata } from "next";
import Image from "next/image";
import { PageIntro } from "@/components/public/page-intro";
import { SAMPLE_PHOTO_CREDITS } from "@/modules/catalog/sample-photos";

export const metadata: Metadata = { title: "Kredit foto produk", robots: { index: false, follow: true } };

export default function PhotoCreditsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-10 pb-20 sm:px-6 sm:pt-14">
      <PageIntro
        title="Kredit Foto Produk"
        description="Foto produk contoh di toko ini berasal dari Wikimedia Commons dengan lisensi bebas. Semua foto dipotong persegi dan dikompres. Foto akan diganti dengan foto produk asli bengkel."
      />
      <ul className="mt-10 divide-y rounded-md border bg-card">
        {Object.entries(SAMPLE_PHOTO_CREDITS).map(([src, credit]) => (
          <li key={src} className="flex items-center gap-4 px-4 py-3">
            <Image src={src} alt="" width={56} height={56} unoptimized className="size-14 shrink-0 rounded-sm border object-cover" />
            <div className="min-w-0 text-sm">
              <p className="truncate font-medium">{credit.author ?? "Penulis tidak dicantumkan"}</p>
              <p className="text-muted-foreground">
                {credit.licenseUrl ? (
                  <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
                    {credit.license}
                  </a>
                ) : (
                  credit.license
                )}
                {" · "}
                <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
                  Sumber
                </a>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
