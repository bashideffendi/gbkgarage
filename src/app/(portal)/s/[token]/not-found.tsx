import Link from "next/link";
import { Button } from "@/components/ui/button";

// Token salah dan token kedaluwarsa tampil sama (SPEC 4.2).
export default function TrackerNotFound() {
  return (
    <div className="mx-auto grid max-w-md place-items-center px-4 py-24 text-center">
      <h1 className="text-[20px] font-semibold">Link Servis Tidak Berlaku</h1>
      <p className="mt-2 text-sm text-muted-foreground">Link ini salah ketik atau sudah kedaluwarsa. Minta link baru ke GBK Garage lewat WhatsApp.</p>
      <Button asChild variant="outline" className="mt-6">
        <Link href="/kontak">Hubungi Bengkel</Link>
      </Button>
    </div>
  );
}
