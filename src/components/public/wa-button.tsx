import { MessageCircleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type WaButtonProps = {
  /** Link wa.me dari lib/wa.ts. null = nomor bengkel belum diatur, tombol nonaktif (SPEC 12.1). */
  href: string | null;
  variant?: "default" | "outline";
  className?: string;
  label?: string;
};

export function WaButton({ href, variant = "default", className, label = "Chat WhatsApp" }: WaButtonProps) {
  const content = (
    <>
      <MessageCircleIcon aria-hidden /> {label}
    </>
  );
  if (!href) {
    return (
      <Button size="lg" variant={variant} disabled className={className}>
        {content}
      </Button>
    );
  }
  return (
    <Button asChild size="lg" variant={variant} className={className}>
      <a href={href} target="_blank" rel="noopener noreferrer">
        {content}
      </a>
    </Button>
  );
}

/** Tombol WA melayang di HP (SPEC 7.1). Tidak dirender kalau nomor belum diatur. */
export function FloatingWa({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "fixed right-4 bottom-4 z-40 inline-flex h-12 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-md sm:hidden",
        "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
      )}
    >
      <MessageCircleIcon className="size-4" aria-hidden /> Chat WhatsApp
    </a>
  );
}
