"use client";

import { ClipboardCheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { beginOpname } from "@/modules/inventory/actions";

export function StartOpnameButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await beginOpname({ note: "" });
          if (!res.ok) toast.error(res.error);
          else {
            toast.success("Opname dimulai. Stok sistem sudah dipotret.");
            router.push(`/admin/stok/opname/${res.data.id}`);
          }
        })
      }
    >
      {pending ? <Spinner /> : <ClipboardCheckIcon aria-hidden />}
      Mulai opname
    </Button>
  );
}
