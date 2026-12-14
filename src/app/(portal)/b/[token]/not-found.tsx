import Link from "next/link";
import { Button } from "@/components/ui/button";

// Token salah dan token kedaluwarsa tampil sama (SPEC 4.2).
export default function BookingNotFound() {
  return (
    <div className="mx-auto grid max-w-md place-items-center px-4 py-24 text-center">
      <h1 className="text-[20px] font-semibold">Link Booking Tidak Berlaku</h1>
      <p className="mt-2 text-sm text-muted-foreground">Link ini salah ketik atau sudah tidak berlaku. Minta link baru ke GBK Garage, atau buat booking baru.</p>
      <Button asChild variant="outline" className="mt-6">
        <Link href="/booking">Booking Servis</Link>
      </Button>
    </div>
  );
}
