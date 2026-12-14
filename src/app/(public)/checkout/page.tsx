import type { Metadata } from "next";
import { Breadcrumbs, PageIntro } from "@/components/public/page-intro";
import { CheckoutForm } from "@/components/public/store/checkout-form";
import { getPublicSiteState } from "@/modules/settings/queries";

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };

export default async function CheckoutPage() {
  const site = await getPublicSiteState();
  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-6">
      <Breadcrumbs items={[{ href: "/keranjang", label: "Keranjang" }, { label: "Checkout" }]} />
      <div className="mt-6">
        <PageIntro title="Checkout" />
      </div>
      <div className="mt-8">
        <CheckoutForm waNumber={site.business?.waNumber ?? null} />
      </div>
    </div>
  );
}
