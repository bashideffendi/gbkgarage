import Link from "next/link";
import { Wordmark } from "./site-header";

export function SiteFooter({ name, fullName, address }: { name: string; fullName: string; address: string }) {
  return (
    <footer className="border-t bg-card">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pt-8 pb-24 text-[13px] text-muted-foreground sm:flex-row sm:items-end sm:justify-between sm:px-6 sm:pb-8">
        <div className="space-y-3">
          <Wordmark name={name} />
          <p>
            {fullName}
            <br />
            {address}
          </p>
        </div>
        <Link
          href="/masuk"
          className="self-start rounded-sm underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 sm:self-auto"
        >
          Masuk tim
        </Link>
      </div>
    </footer>
  );
}
