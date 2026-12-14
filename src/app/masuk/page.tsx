import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { Logo } from "@/components/brand/logo";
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
    <main className="grid min-h-svh bg-background lg:grid-cols-2">
      <section className="relative hidden items-center justify-center overflow-hidden bg-[#1a1717] lg:flex">
        <Logo className="h-44" title={siteConfig.fullName} />
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-primary" />
      </section>

      <div className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-sm">
          <Logo className="h-14 lg:hidden" title={siteConfig.fullName} />
          <h1 className="mt-10 text-[26px] font-semibold tracking-[-0.02em] lg:mt-0">Masuk</h1>
          <div className="mt-8">
            <LoginForm next={next} />
          </div>
        </div>
      </div>
    </main>
  );
}
