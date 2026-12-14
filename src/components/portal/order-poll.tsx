"use client";

import { usePollRefresh } from "@/hooks/use-poll-refresh";

/** Status pesanan di /o/ diperbarui tiap 30 detik (polling, bukan WebSocket). */
export function OrderPoll({ token }: { token: string }) {
  usePollRefresh(`/api/poll/o?t=${encodeURIComponent(token)}`, 30_000);
  return null;
}
