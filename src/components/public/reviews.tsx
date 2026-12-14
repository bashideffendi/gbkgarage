import { StarIcon } from "lucide-react";
import { formatDateShort } from "@/lib/date";
import { cn } from "@/lib/utils";
import type { PublicReview } from "@/modules/crm/portal";

export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn("inline-flex text-attention", className)} role="img" aria-label={`${rating} dari 5 bintang`}>
      {Array.from({ length: 5 }, (_, i) => (
        <StarIcon key={i} className={cn("size-4", i < rating ? "fill-current" : "text-muted-foreground/30")} aria-hidden />
      ))}
    </span>
  );
}

export function ReviewCard({ review }: { review: PublicReview }) {
  return (
    <figure className="flex h-full flex-col gap-3 rounded-md border bg-card p-5">
      <Stars rating={review.rating} />
      {review.comment ? <blockquote className="text-pretty whitespace-pre-line">{review.comment}</blockquote> : null}
      <figcaption className="mt-auto text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{review.name}</span>
        {review.generation ? ` · ${review.generation}` : ""} · {formatDateShort(review.at)}
      </figcaption>
    </figure>
  );
}
