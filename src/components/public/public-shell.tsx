import { PublicTrialBar } from "@/components/sample-banner";
import { siteConfig } from "@/config/site";
import { buildWaLink } from "@/lib/wa";
import type { PublicSiteState } from "@/modules/settings/queries";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { FloatingWa } from "./wa-button";

export const DEFAULT_WA_MESSAGE = "Halo GBK Garage, saya mau tanya servis Sirion.";

export function waLinkFor(site: PublicSiteState, message = DEFAULT_WA_MESSAGE): string | null {
  return site.business?.waNumber ? buildWaLink(site.business.waNumber, message) : null;
}

/** Kerangka halaman publik: bar uji coba, header, footer, tombol WA melayang. */
export function PublicShell({ site, children, floatingWa = true }: { site: PublicSiteState; children: React.ReactNode; floatingWa?: boolean }) {
  const name = site.business?.name ?? siteConfig.name;
  const city = site.business?.city ?? siteConfig.city;
  const waLink = waLinkFor(site);
  return (
    <div className="flex min-h-svh flex-col text-base">
      <div className="contents print:hidden">
        {site.isPrototype ? <PublicTrialBar /> : null}
        <SiteHeader name={name} waLink={waLink} />
      </div>
      <main className="flex-1">{children}</main>
      <div className="contents print:hidden">
        <SiteFooter
          name={name}
          fullName={site.business?.fullName ?? siteConfig.fullName}
          address={site.business ? `${site.business.address}, ${site.business.city}` : city}
        />
      </div>
      {floatingWa ? <FloatingWa href={waLink} /> : null}
    </div>
  );
}
