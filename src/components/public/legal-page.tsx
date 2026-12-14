import { PageIntro } from "@/components/public/page-intro";
import type { LegalSection } from "@/modules/content/legal";

/** Halaman teks panjang (privasi, ketentuan): lebar baca nyaman, judul bagian bernomor. */
export function LegalPage({ title, description, updated, sections }: { title: string; description: string; updated: string; sections: LegalSection[] }) {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-10 pb-20 sm:px-6 sm:pt-14">
      <PageIntro title={title} description={description}>
        <p className="mt-3 text-[13px] text-muted-foreground">Terakhir diperbarui {updated}</p>
      </PageIntro>
      <div className="mt-10 space-y-8">
        {sections.map((s, i) => (
          <section key={s.title} aria-labelledby={`bagian-${i + 1}`}>
            <h2 id={`bagian-${i + 1}`} className="flex gap-3 text-lg font-semibold">
              <span className="text-muted-foreground tabular">{i + 1}.</span>
              {s.title}
            </h2>
            <div className="mt-2 space-y-2 pl-7 text-[15px] leading-relaxed text-pretty text-muted-foreground">
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
