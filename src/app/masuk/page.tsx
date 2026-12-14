import { WrenchIcon } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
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
    <main className="grid min-h-svh bg-background lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <section aria-hidden className="relative hidden overflow-hidden border-r bg-muted lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Brand />
        <div className="max-w-md">
          <p className="text-[34px] leading-[1.08] font-semibold tracking-[-0.03em] text-balance">Dari booking sampai nota, semua di satu tempat.</p>
          <p className="mt-4 text-[15px] text-muted-foreground">Dashboard tim {siteConfig.fullName}.</p>
        </div>
        <Image
          src="/images/sirion.webp"
          alt=""
          width={900}
          height={500}
          priority
          unoptimized
          className="pointer-events-none -mr-24 -mb-6 ml-auto h-auto w-[115%] max-w-none mix-blend-multiply select-none dark:hidden"
        />
      </section>

      <div className="flex flex-col px-5 py-8 sm:px-10">
        <div className="lg:hidden">
          <Brand />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Masuk</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Gunakan akun yang dibuat oleh Pemilik.</p>
          <div className="mt-8">
            <LoginForm next={next} />
          </div>
          <p className="mt-6 text-[13px] text-muted-foreground">Lupa kata sandi? Minta Pemilik menyetel ulang.</p>
        </div>
        <p className="text-center text-[12px] text-muted-foreground lg:text-left">© {new Date().getFullYear()} {siteConfig.fullName}</p>
      </div>
    </main>
  );
}

function Brand() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex size-8 items-center justify-center rounded-sm bg-primary text-primary-foreground">
        <WrenchIcon className="size-4" aria-hidden />
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold tracking-tight">{siteConfig.name}</span>
        <span className="block text-[11px] text-muted-foreground">Dashboard Tim</span>
      </span>
    </span>
  );
}
