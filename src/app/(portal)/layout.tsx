import { PublicShell } from "@/components/public/public-shell";
import { getPublicSiteState } from "@/modules/settings/queries";

// Halaman bertoken untuk pelanggan (/b /s /o /k /r). Tidak pernah diindeks.
export const metadata = { robots: { index: false, follow: false } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const site = await getPublicSiteState();
  return (
    <PublicShell site={site} floatingWa={false}>
      {children}
    </PublicShell>
  );
}
