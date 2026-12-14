import { FlaskConicalIcon } from "lucide-react";
import { SAMPLE_FLAG_LABEL, type SampleFlag } from "@/lib/labels";

/** Banner dashboard selama masih ada data contoh (SPEC 12.1). */
export function SampleDataBanner({ flags }: { flags: SampleFlag[] }) {
  if (flags.length === 0) return null;
  const list = flags.map((f) => SAMPLE_FLAG_LABEL[f]).join(", ");
  return (
    <div role="status" data-admin-chrome className="flex items-start gap-2 border-b bg-attention-subtle px-4 py-2 text-[13px] text-attention">
      <FlaskConicalIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        <span className="font-medium">Mode prototipe.</span> Masih data contoh: {list}.
        <span className="hidden sm:inline"> Pengaturan untuk menggantinya menyusul di fase berikutnya.</span>
      </p>
    </div>
  );
}

/** Bar tipis di halaman publik selama masih ada data contoh (SPEC 12.1). */
export function PublicTrialBar() {
  return (
    <div role="status" className="bg-attention-subtle px-4 py-1.5 text-center text-[13px] text-attention">
      Situs masih uji coba. Harga dan jadwal belum final.
    </div>
  );
}
