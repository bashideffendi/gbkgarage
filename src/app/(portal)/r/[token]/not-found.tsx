import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ReviewNotFound() {
  return (
    <div className="mx-auto grid max-w-md place-items-center px-4 py-24 text-center">
      <h1 className="text-[20px] font-semibold">Link Ulasan Tidak Berlaku</h1>
      <p className="mt-2 text-sm text-muted-foreground">Link ini salah ketik atau sudah lewat 30 hari. Terima kasih sudah servis di GBK Garage.</p>
      <Button asChild variant="outline" className="mt-6">
        <Link href="/kontak">Hubungi Bengkel</Link>
      </Button>
    </div>
  );
}
