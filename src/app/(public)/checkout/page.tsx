import type { Metadata } from "next";
import { Breadcrumbs, PageIntro } from "@/components/public/page-intro";
import { CheckoutForm } from "@/components/public/store/checkout-form";

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-6">
      <Breadcrumbs items={[{ href: "/keranjang", label: "Keranjang" }, { label: "Checkout" }]} />
      <div className="mt-6">
        <PageIntro title="Checkout" />
      </div>
      <div className="mt-8">
        <CheckoutForm />
      </div>
    </div>
  );
}
