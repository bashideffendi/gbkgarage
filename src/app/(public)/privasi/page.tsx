import type { Metadata } from "next";
import { LegalPage } from "@/components/public/legal-page";
import { LEGAL_UPDATED, PRIVACY_SECTIONS } from "@/modules/content/legal";

export const metadata: Metadata = {
  title: "Kebijakan privasi",
  description: "Data apa yang disimpan GBK Garage, untuk apa, dan bagaimana kami menjaganya.",
  alternates: { canonical: "/privasi" },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Kebijakan Privasi"
      description="Data apa yang kami simpan, untuk apa, dan bagaimana kami menjaganya."
      updated={LEGAL_UPDATED}
      sections={PRIVACY_SECTIONS}
    />
  );
}
