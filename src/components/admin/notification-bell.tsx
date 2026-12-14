"use client";

import { BellIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatRelative } from "@/lib/date";
import { markAllNotificationsRead } from "@/modules/notify/actions";

export type NotificationItem = {
  id: string;
  title: string;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

export function NotificationBell({ items, unread }: { items: NotificationItem[]; unread: number }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [optimisticUnread, setOptimisticUnread] = useOptimistic(unread);

  function markAll() {
    startTransition(async () => {
      setOptimisticUnread(0);
      const result = await markAllNotificationsRead();
      if (!result.ok) toast.error(result.error);
      router.refresh();
    });
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={optimisticUnread > 0 ? `Notifikasi, ${optimisticUnread} belum dibaca` : "Notifikasi"}
        >
          <BellIcon aria-hidden />
          {optimisticUnread > 0 ? (
            <span className="tabular absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground ring-2 ring-background">
              {optimisticUnread > 9 ? "9+" : optimisticUnread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <p className="text-sm font-medium">Notifikasi</p>
          {optimisticUnread > 0 ? (
            <Button variant="link" size="sm" className="h-auto px-0" onClick={markAll} disabled={isPending}>
              Tandai Semua Dibaca
            </Button>
          ) : null}
        </div>
        {items.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            Belum ada notifikasi. Booking, bukti bayar, dan pesanan baru akan muncul di sini.
          </p>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {items.map((n) => {
              const content = (
                <>
                  <p className="flex items-center gap-2 text-sm font-medium">
                    {!n.readAt && optimisticUnread > 0 ? (
                      <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-label="Belum dibaca" />
                    ) : null}
                    {n.title}
                  </p>
                  <p className="text-[13px] text-muted-foreground">{n.body}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{formatRelative(new Date(n.createdAt))}</p>
                </>
              );
              return (
                <li key={n.id}>
                  {n.href ? (
                    <Link href={n.href} className="block px-3 py-2 hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                      {content}
                    </Link>
                  ) : (
                    <div className="px-3 py-2">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="border-t px-3 py-2">
          <Link href="/admin/notifikasi" className="text-[13px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            Atur notifikasi push di perangkat ini
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
