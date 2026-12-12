import { PublicShell } from "@/components/public/public-shell";
import { getPublicSiteState } from "@/modules/settings/queries";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const site = await getPublicSiteState();
  return <PublicShell site={site}>{children}</PublicShell>;
}
