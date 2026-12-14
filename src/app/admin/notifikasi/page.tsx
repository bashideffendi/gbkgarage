import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { PushSettings } from "@/components/admin/push-settings";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Notifikasi" };

export default async function NotificationSettingsPage() {
  await requireUser("/admin/notifikasi");
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Notifikasi" description="Atur notifikasi push untuk perangkat yang sedang kamu pakai." />
      <PushSettings />
      <section className="space-y-3">
        <h2 className="text-base font-semibold">Pakai di IPhone</h2>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>Buka dashboard ini di Safari.</li>
          <li>Ketuk tombol Bagikan (kotak dengan panah ke atas).</li>
          <li>Pilih &ldquo;Tambahkan ke Layar Utama&rdquo;, lalu ketuk Tambah.</li>
          <li>Buka GBK Garage dari ikon di Layar Utama, masuk, lalu kembali ke halaman ini.</li>
          <li>Ketuk &ldquo;Aktifkan notifikasi&rdquo; dan pilih Izinkan.</li>
        </ol>
      </section>
      <section className="space-y-3">
        <h2 className="text-base font-semibold">Pakai di Android</h2>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>Buka dashboard di Chrome, lalu ketuk &ldquo;Aktifkan notifikasi&rdquo; di atas.</li>
          <li>Supaya terasa seperti aplikasi, pilih menu ⋮ → &ldquo;Instal aplikasi&rdquo; atau &ldquo;Tambahkan ke layar utama&rdquo;.</li>
        </ol>
      </section>
      <p className="text-[13px] text-muted-foreground">
        Isi notifikasi tidak memuat nomor HP, alamat, atau nominal karena bisa terbaca di layar kunci. Semua notifikasi juga tersimpan di
        ikon lonceng.
      </p>
    </div>
  );
}
