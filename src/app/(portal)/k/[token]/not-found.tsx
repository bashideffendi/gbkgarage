import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function CardNotFound() {
  return (
    <div className="mx-auto grid max-w-md place-items-center px-4 py-24 text-center">
      <h1 className="text-[20px] font-semibold">Link kartu tidak berlaku</h1>
      <p className="mt-2 text-sm text-muted-foreground">Link ini salah ketik atau sudah diganti. Minta link kartu yang baru ke GBK Garage lewat WhatsApp.</p>
      <Button asChild variant="outline" className="mt-6">
        <Link href="/kontak">Hubungi bengkel</Link>
      </Button>
    </div>
  );
}
