import type { Metadata } from "next";
import { PageIntro } from "@/components/public/page-intro";
import { CartView } from "@/components/public/store/cart-view";

export const metadata: Metadata = { title: "Keranjang", robots: { index: false, follow: false } };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 pb-20 sm:px-6 sm:pt-14">
      <PageIntro title="Keranjang" />
      <div className="mt-8">
        <CartView />
      </div>
    </div>
  );
}
