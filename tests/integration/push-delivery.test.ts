import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Kriteria F1 "push diterima": notifikasi booking baru → web-push dipanggil untuk langganan OWNER/ADMIN,
// dan langganan yang sudah mati (410) dihapus. Layanan push asli (FCM/APNs) diganti mock.

const sendNotification = vi.fn();
vi.mock("web-push", () => ({ setVapidDetails: vi.fn(), sendNotification }));

try {
  process.loadEnvFile();
} catch {
  // CI mengisi env sendiri
}
const url = process.env.DATABASE_URL_TEST;
const usable = !!url && new URL(url).pathname.endsWith("_test");

describe.skipIf(!usable)("pengiriman Web Push", () => {
  const ids = { admin: "itest_push_admin", mekanik: "itest_push_mek" };
  let db: typeof import("@/lib/db").db;
  let notify: typeof import("@/modules/notify/service");

  async function cleanup() {
    await db.pushSubscription.deleteMany({ where: { userId: { in: Object.values(ids) } } });
    await db.notification.deleteMany({ where: { userId: { in: Object.values(ids) } } });
    await db.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
  }

  beforeAll(async () => {
    execSync("pnpm exec prisma migrate deploy", { stdio: "ignore", env: { ...process.env, DATABASE_URL: url } });
    process.env.DATABASE_URL = url;
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "test-public";
    process.env.VAPID_PRIVATE_KEY = "test-private";
    process.env.VAPID_SUBJECT = "mailto:test@example.test";
    ({ db } = await import("@/lib/db"));
    notify = await import("@/modules/notify/service");
    await cleanup();
    await db.user.createMany({
      data: [
        { id: ids.admin, name: "Admin Push", email: "push-admin@example.test", role: "ADMIN", emailVerified: true },
        { id: ids.mekanik, name: "Mekanik Push", email: "push-mek@example.test", role: "MEKANIK", emailVerified: true },
      ],
    });
    await db.pushSubscription.createMany({
      data: [
        { userId: ids.admin, endpoint: "https://push.example.test/alive", p256dh: "p", auth: "a" },
        { userId: ids.admin, endpoint: "https://push.example.test/gone", p256dh: "p", auth: "a" },
        { userId: ids.mekanik, endpoint: "https://push.example.test/mekanik", p256dh: "p", auth: "a" },
      ],
    });
  }, 60_000);

  afterAll(async () => {
    if (!db) return;
    await cleanup();
  });

  it("mengirim ke peran tujuan saja dan menghapus langganan mati", async () => {
    sendNotification.mockImplementation(async (sub: { endpoint: string }) => {
      if (sub.endpoint.endsWith("/gone")) throw Object.assign(new Error("Gone"), { statusCode: 410 });
      return { statusCode: 201 };
    });
    const note = await db.$transaction((tx) =>
      notify.notifyRoles(tx, ["ADMIN"], { title: "Booking baru", body: "AD1234XY, Sen 15 Des 09.00", href: "/admin/booking" }),
    );
    // Hanya user uji ini yang dicek (DB test bisa berisi user seed lain).
    await notify.deliverPush({ ...note, userIds: note.userIds.filter((id) => Object.values(ids).includes(id)) });

    const endpoints = sendNotification.mock.calls.map((c) => (c[0] as { endpoint: string }).endpoint);
    expect(endpoints).toContain("https://push.example.test/alive");
    expect(endpoints).not.toContain("https://push.example.test/mekanik");
    const payload = JSON.parse(sendNotification.mock.calls[0]![1] as string);
    expect(payload).toMatchObject({ title: "Booking baru", href: "/admin/booking" });
    expect(await db.pushSubscription.count({ where: { endpoint: "https://push.example.test/gone" } })).toBe(0);
    expect(await db.notification.count({ where: { userId: ids.admin, title: "Booking baru" } })).toBe(1);
    expect(await db.notification.count({ where: { userId: ids.mekanik } })).toBe(0);
  });
});
