"use client";

import { usePathname } from "next/navigation";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";

/** Dark mode hanya di dashboard (SPEC 11.2). Website dan portal selalu terang.
 * TooltipProvider ada di layout dashboard supaya JS halaman publik tetap kecil (SPEC 14, anggaran kinerja). */
export function Providers({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isDashboard = pathname.startsWith("/admin");

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      forcedTheme={isDashboard ? undefined : "light"}
    >
      {children}
      <Toaster position="bottom-right" />
    </ThemeProvider>
  );
}
