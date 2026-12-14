import type { Metadata } from "next";
import { LegalPage } from "@/components/public/legal-page";
import { LEGAL_UPDATED, TERMS_SECTIONS } from "@/modules/content/legal";

export const metadata: Metadata = {
  title: "Ketentuan layanan",
  description: "Booking, garansi servis, pembayaran, pengiriman, dan retur part di GBK Garage.",
  alternates: { canonical: "/ketentuan" },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Ketentuan layanan"
      description="Booking, garansi servis, pembayaran, pengiriman, dan retur part."
      updated={LEGAL_UPDATED}
      sections={TERMS_SECTIONS}
    />
  );
}
