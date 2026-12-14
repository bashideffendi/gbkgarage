import type { Metadata } from "next";
import Link from "next/link";
import { ChangePasswordForm } from "@/components/admin/settings/change-password-form";
import { siteConfig } from "@/config/site";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Ganti kata sandi", robots: { index: false, follow: false } };

export default async function ChangePasswordPage() {
  const user = await requireUser("/ganti-sandi");
  const forced = user.mustChangePassword === true;
  return (
    <main className="flex min-h-svh flex-col bg-background px-4 py-8">
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6">
        <div>
          <p className="text-lg font-semibold tracking-tight">{siteConfig.name}</p>
          <h1 className="text-sm text-muted-foreground">{forced ? "Buat kata sandi baru sebelum mulai" : "Ganti kata sandi"}</h1>
        </div>
        <div className="rounded-lg border bg-card p-5">
          {forced ? (
            <p className="mb-4 text-sm text-muted-foreground">
              Halo {user.name}, akunmu masih memakai kata sandi sementara dari Pemilik. Ganti dengan kata sandi milikmu sendiri (minimal 10 karakter).
            </p>
          ) : null}
          <ChangePasswordForm />
        </div>
        {forced ? null : (
          <Link href="/admin" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
            Kembali ke dashboard
          </Link>
        )}
      </div>
    </main>
  );
}
