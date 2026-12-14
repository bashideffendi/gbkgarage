"use client";

import { CheckCircle2Icon, StarIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { submitReview } from "@/modules/crm/actions";

const HINT = ["", "Kecewa", "Kurang puas", "Cukup", "Puas", "Sangat puas"];

/** Formulir ulasan /r/ (SPEC 7.8): bintang, komentar, izin tayang. Honeypot + waktu isi seperti form publik lain. */
export function ReviewForm({ token }: { token: string }) {
  const [startedAt] = useState(() => Date.now());
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [allowPublish, setAllowPublish] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const shown = hover || rating;

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-10 text-center" role="status">
        <CheckCircle2Icon className="size-10 text-ok" aria-hidden />
        <h2 className="text-lg font-semibold">Terima kasih!</h2>
        <p className="max-w-sm text-sm text-muted-foreground">Ulasanmu sudah kami terima. Masukanmu membantu kami melayani Sirion-mu lebih baik.</p>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="space-y-6 rounded-xl border bg-card p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!rating) {
          setError("Pilih bintang 1 sampai 5.");
          return;
        }
        setError(null);
        const website = String(new FormData(e.currentTarget).get("website") ?? "");
        start(async () => {
          const res = await submitReview({ token, rating, comment, allowPublish, website, startedAt });
          if (res.ok) setDone(true);
          else toast.error(res.error);
        });
      }}
    >
      <fieldset>
        <legend className="text-sm font-medium">Seberapa puas kamu dengan servisnya?</legend>
        <div className="mt-3 flex items-center gap-1" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} bintang, ${HINT[n]}`}
              onClick={() => {
                setRating(n);
                setError(null);
              }}
              onMouseEnter={() => setHover(n)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowUp") setRating(Math.min(5, (rating || 0) + 1));
                if (e.key === "ArrowLeft" || e.key === "ArrowDown") setRating(Math.max(1, (rating || 2) - 1));
              }}
              className="grid size-11 place-items-center rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <StarIcon className={cn("size-8 transition-colors", n <= shown ? "fill-attention text-attention" : "text-muted-foreground/40")} aria-hidden />
            </button>
          ))}
          <span className="ml-2 text-sm text-muted-foreground" aria-live="polite">
            {shown ? HINT[shown] : ""}
          </span>
        </div>
        {error ? (
          <p className="mt-2 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </fieldset>

      <Field>
        <FieldLabel htmlFor="review-comment">Ceritakan pengalamanmu (opsional)</FieldLabel>
        <Textarea id="review-comment" rows={4} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Mis. keluhan beres, mekanik menjelaskan dengan jelas, selesai tepat waktu." />
        <FieldDescription className="tabular">{comment.length}/1.000</FieldDescription>
      </Field>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" checked={allowPublish} onChange={(e) => setAllowPublish(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
        <span>
          Boleh ditampilkan di website GBK Garage
          <span className="block text-[13px] text-muted-foreground">Hanya nama depan dan inisial yang tampil. Nomor HP dan plat tidak pernah ditampilkan.</span>
        </span>
      </label>

      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending}>
        {pending ? <Spinner /> : null}
        Kirim ulasan
      </Button>
    </form>
  );
}
