"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { markPurchasePaid } from "@/modules/inventory/actions";

export function PayPurchase({ purchaseId, accounts }: { purchaseId: string; accounts: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect aria-label="Dibayar dari" value={accountId} onChange={(e) => setAccountId(e.target.value)} className="h-9 w-auto">
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </NativeSelect>
      <Button
        disabled={pending || !accountId}
        onClick={() =>
          start(async () => {
            const res = await markPurchasePaid({ purchaseId, accountId });
            if (!res.ok) toast.error(res.error);
            else {
              toast.success("Pembelian ditandai lunas.");
              router.refresh();
            }
          })
        }
      >
        Tandai lunas
      </Button>
    </div>
  );
}
