import Link from "next/link";
import { NAV_ITEMS, Wordmark } from "./site-header";

export function SiteFooter({ name, fullName, address }: { name: string; fullName: string; address: string }) {
  return (
    <footer className="border-t bg-card">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 pt-12 pb-24 text-[13px] text-muted-foreground sm:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))] sm:px-6 sm:pb-10">
        <div className="space-y-4">
          <Wordmark name={name} />
          <p className="max-w-xs">
            {fullName}
            <br />
            {address}
          </p>
        </div>
        <nav aria-label="Tautan situs">
          <p className="font-medium text-foreground">Situs</p>
          <ul className="mt-3 space-y-2">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <FooterLink href={item.href}>{item.label}</FooterLink>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <p className="font-medium text-foreground">Lainnya</p>
          <ul className="mt-3 space-y-2">
            <li>
              <FooterLink href="/ulasan">Ulasan pelanggan</FooterLink>
            </li>
            <li>
              <FooterLink href="/keranjang">Keranjang</FooterLink>
            </li>
            <li>
              <FooterLink href="/privasi">Kebijakan privasi</FooterLink>
            </li>
            <li>
              <FooterLink href="/ketentuan">Ketentuan layanan</FooterLink>
            </li>
            <li>
              <FooterLink href="/toko/kredit-foto">Kredit foto produk</FooterLink>
            </li>
            <li>
              <FooterLink href="/masuk">Masuk tim</FooterLink>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="rounded-sm underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {children}
    </Link>
  );
}
