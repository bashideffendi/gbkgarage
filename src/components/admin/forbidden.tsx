import { LockIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

export function Forbidden() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <LockIcon />
        </EmptyMedia>
        <EmptyTitle>Tidak punya akses</EmptyTitle>
        <EmptyDescription>Halaman ini hanya untuk Pemilik. Minta Pemilik membukanya kalau datanya diperlukan.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline" size="sm">
          <Link href="/admin">Kembali ke Hari Ini</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
