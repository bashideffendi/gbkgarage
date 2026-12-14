"use client";

import { usePollRefresh } from "@/hooks/use-poll-refresh";

export function WoBoardPoll() {
  usePollRefresh("/api/poll/board", 15_000);
  return null;
}
