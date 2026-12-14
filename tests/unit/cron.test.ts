import { describe, expect, it } from "vitest";
import { isValidCronSecret } from "@/lib/cron";
import { morningSummaryText } from "@/modules/cron/service";
import { pushBody } from "@/lib/push";

describe("isValidCronSecret", () => {
  const secret = "s".repeat(32);
  it("menerima secret yang sama", () => expect(isValidCronSecret(secret, secret)).toBe(true));
  it("menolak secret beda / kosong", () => {
    expect(isValidCronSecret("x".repeat(32), secret)).toBe(false);
    expect(isValidCronSecret(null, secret)).toBe(false);
    expect(isValidCronSecret("", secret)).toBe(false);
  });
  it("menolak bila CRON_SECRET belum diisi atau terlalu pendek", () => {
    expect(isValidCronSecret("abc", undefined)).toBe(false);
    expect(isValidCronSecret("short", "short")).toBe(false);
  });
});

describe("morningSummaryText", () => {
  it("menggabungkan bagian yang ada", () => {
    expect(morningSummaryText({ bookingsToday: 6, pendingBookings: 0, bookingsTomorrow: 2, lowStock: 3 })).toBe(
      "6 booking hari ini, 2 booking besok perlu diingatkan, 3 part di bawah stok minimum.",
    );
  });
  it("null kalau tidak ada apa-apa", () => {
    expect(morningSummaryText({ bookingsToday: 0, pendingBookings: 0, bookingsTomorrow: 0, lowStock: 0 })).toBeNull();
  });
});

describe("pushBody", () => {
  it("memotong teks dan memaksa href internal", () => {
    const body = JSON.parse(pushBody({ title: "t".repeat(200), body: "b", href: "https://jahat.example" }));
    expect(body.title).toHaveLength(80);
    expect(body.href).toBe("/admin");
  });
});
