"use server";

import { z } from "zod";
import { runAction } from "@/lib/action";

/** Tandai semua notifikasi milik user sebagai dibaca. State UI, jadi tidak diaudit. */
export async function markAllNotificationsRead() {
  return runAction({
    input: {},
    schema: z.object({}),
    permission: "dashboard.view",
    run: async ({ tx, user }) => {
      const { count } = await tx.notification.updateMany({
        where: { userId: user.id, readAt: null },
        data: { readAt: new Date() },
      });
      return { result: { count }, audit: null };
    },
  });
}
