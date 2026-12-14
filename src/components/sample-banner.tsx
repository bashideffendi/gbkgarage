import { FlaskConicalIcon } from "lucide-react";
import Link from "next/link";
import { SAMPLE_FLAG_LABEL, type SampleFlag } from "@/lib/labels";

/** Banner dashboard selama masih ada data contoh (SPEC 12.1). */
export function SampleDataBanner({ flags }: { flags: SampleFlag[] }) {
  if (flags.length === 0) return null;
  const list = flags.map((f) => SAMPLE_FLAG_LABEL[f]).join(", ");
  return (
    <div role="status" data-admin-chrome className="flex items-center gap-2 border-b border-attention/15 bg-attention-subtle/70 px-4 py-1.5 text-[12px] text-attention sm:px-6">
      <FlaskConicalIcon className="size-3.5 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 truncate" title={`Masih data contoh: ${list}`}>
        <span className="font-semibold">Mode prototipe</span>
        <span className="hidden sm:inline">
          <span className="opacity-60"> · </span>Masih data contoh: {list}.
        </span>
      </p>
      <Link href="/admin/pengaturan" className="shrink-0 font-medium underline-offset-2 hover:underline">
        Ganti di Pengaturan
      </Link>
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
