import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { siteConfig } from "@/config/site";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Masuk",
  robots: { index: false, follow: false },
};

/** Hanya path di dalam /admin yang boleh jadi tujuan setelah masuk (mencegah open redirect). */
function safeNext(value: string | string[] | undefined): string {
  const next = Array.isArray(value) ? value[0] : value;
  return next && next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin";
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const next = safeNext((await searchParams).next);
  if (await getCurrentUser()) redirect(next);

  return (
    <main className="flex min-h-svh flex-col bg-background px-4 py-8">
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6">
        <div>
          <p className="text-lg font-semibold tracking-tight">{siteConfig.name}</p>
          <p className="text-sm text-muted-foreground">Masuk ke dashboard tim</p>
        </div>
        <div className="rounded-lg border bg-card p-5">
          <LoginForm next={next} />
        </div>
        <p className="text-xs text-muted-foreground">
          Akun dibuat oleh Pemilik bengkel. Lupa kata sandi? Minta Pemilik menyetel ulang.
        </p>
      </div>
    </main>
  );
}
