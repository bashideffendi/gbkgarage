import { describe, expect, it } from "vitest";
import { wibToUtc } from "@/lib/date";
import {
  addDays,
  buildCalendar,
  buildDay,
  buildIcs,
  canCustomerCancel,
  canMarkNoShow,
  canTransition,
  checkSlot,
  closingTimeOn,
  openingHoursText,
  customerCancelDeadline,
  daySlotTimes,
  isDateKey,
  shortName,
  weekdayOf,
} from "@/modules/booking/service";
import { bookingWaVars } from "@/modules/booking/wa";
import { schedule } from "../../prisma/seed/sample/settings";

// 14 Des 2026 = Senin, 18 Des = Jumat, 20 Des = Minggu.
const MONDAY = "2026-12-14";
const FRIDAY = "2026-12-18";
const SUNDAY = "2026-12-20";

describe("daySlotTimes", () => {
  it("membagi jam buka per 60 menit dan melewati istirahat", () => {
    expect(daySlotTimes(schedule, MONDAY)).toEqual(["08:00", "09:00", "10:00", "11:00", "13:00", "14:00", "15:00"]);
  });

  it("istirahat Jumat 11.30 menggeser slot ke 13.00", () => {
    expect(daySlotTimes(schedule, FRIDAY)).toEqual(["08:00", "09:00", "10:00", "13:00", "14:00", "15:00"]);
  });

  it("Minggu tutup", () => {
    expect(daySlotTimes(schedule, SUNDAY)).toEqual([]);
  });

  it("slot tidak melewati jam tutup", () => {
    const s = { ...schedule, slotMinutes: 90 };
    expect(daySlotTimes(s, MONDAY)).toEqual(["08:00", "09:30", "13:00", "14:30"]);
  });
});

describe("tanggal", () => {
  it("weekdayOf dan addDays", () => {
    expect(weekdayOf(MONDAY)).toBe(1);
    expect(weekdayOf(SUNDAY)).toBe(0);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("isDateKey menolak tanggal yang tidak ada", () => {
    expect(isDateKey("2026-12-14")).toBe(true);
    expect(isDateKey("2026-02-30")).toBe(false);
    expect(isDateKey("14-12-2026")).toBe(false);
  });
});

describe("buildDay", () => {
  const now = wibToUtc(MONDAY, "07:00");

  it("slot sebelum batas 2 jam ke depan berstatus lewat, slot penuh tidak bisa dipilih", () => {
    const counts = new Map([[wibToUtc(MONDAY, "10:00").toISOString(), 2], [wibToUtc(MONDAY, "11:00").toISOString(), 1]]);
    const day = buildDay({ schedule, date: MONDAY, now, counts });
    const byTime = Object.fromEntries(day.slots.map((s) => [s.time, s]));
    expect(byTime["08:00"]?.state).toBe("past");
    expect(byTime["09:00"]?.state).toBe("available");
    expect(byTime["10:00"]?.state).toBe("full");
    expect(byTime["11:00"]).toMatchObject({ state: "available", remaining: 1, booked: 1 });
  });

  it("admin boleh mengabaikan batas jam minimal", () => {
    const day = buildDay({ schedule, date: MONDAY, now, counts: new Map(), ignoreLead: true });
    expect(day.slots[0]?.state).toBe("available");
  });

  it("tanggal di BlockedDate tutup beserta alasannya", () => {
    const day = buildDay({ schedule, date: MONDAY, now, counts: new Map(), blocked: new Map([[MONDAY, "Libur nasional"]]) });
    expect(day).toMatchObject({ closed: true, closedReason: "Libur nasional", slots: [] });
  });

  it("kalender mencakup hari ini sampai 30 hari ke depan", () => {
    const days = buildCalendar({ schedule, now, counts: new Map() });
    expect(days).toHaveLength(31);
    expect(days[0]?.date).toBe(MONDAY);
    expect(days.find((d) => d.date === SUNDAY)?.closed).toBe(true);
  });
});

describe("checkSlot", () => {
  const now = wibToUtc(MONDAY, "07:00");

  it("menerima slot yang sah", () => {
    const r = checkSlot({ schedule, date: MONDAY, time: "13:00", now });
    expect(r).toEqual({ ok: true, start: new Date("2026-12-14T06:00:00.000Z") });
  });

  it("menolak jam di luar daftar, hari tutup, terlalu dekat, dan terlalu jauh", () => {
    expect(checkSlot({ schedule, date: MONDAY, time: "12:00", now })).toEqual({ ok: false, reason: "not_a_slot" });
    expect(checkSlot({ schedule, date: SUNDAY, time: "09:00", now })).toEqual({ ok: false, reason: "closed" });
    expect(checkSlot({ schedule, date: MONDAY, time: "08:00", now })).toEqual({ ok: false, reason: "too_soon" });
    expect(checkSlot({ schedule, date: addDays(MONDAY, 32), time: "09:00", now })).toEqual({ ok: false, reason: "too_far" });
    expect(checkSlot({ schedule, date: MONDAY, time: "09:00", now, blocked: new Map([[MONDAY, "x"]]) })).toEqual({ ok: false, reason: "closed" });
  });

  it("admin boleh memilih slot yang sudah dekat", () => {
    expect(checkSlot({ schedule, date: MONDAY, time: "08:00", now, ignoreLead: true }).ok).toBe(true);
  });
});

describe("status", () => {
  it("transisi mengikuti tabel SPEC 6.2", () => {
    expect(canTransition("PENDING", "CONFIRMED")).toBe(true);
    expect(canTransition("PENDING", "NO_SHOW")).toBe(false);
    expect(canTransition("CONFIRMED", "NO_SHOW")).toBe(true);
    expect(canTransition("CANCELLED", "CONFIRMED")).toBe(false);
    expect(canTransition("CHECKED_IN", "CANCELLED")).toBe(false);
  });

  it("pelanggan bisa membatalkan sampai H-1 pukul 18.00 WIB", () => {
    const slotStart = wibToUtc("2026-12-16", "09:00");
    expect(customerCancelDeadline(slotStart).toISOString()).toBe(wibToUtc("2026-12-15", "18:00").toISOString());
    expect(canCustomerCancel({ status: "PENDING", slotStart }, wibToUtc("2026-12-15", "17:59"))).toBe(true);
    expect(canCustomerCancel({ status: "CONFIRMED", slotStart }, wibToUtc("2026-12-15", "18:00"))).toBe(false);
    expect(canCustomerCancel({ status: "CANCELLED", slotStart }, wibToUtc("2026-12-14", "09:00"))).toBe(false);
  });

  it("tidak datang hanya setelah jam booking lewat", () => {
    const slotStart = wibToUtc(MONDAY, "09:00");
    expect(canMarkNoShow({ status: "CONFIRMED", slotStart }, wibToUtc(MONDAY, "08:59"))).toBe(false);
    expect(canMarkNoShow({ status: "CONFIRMED", slotStart }, wibToUtc(MONDAY, "09:00"))).toBe(true);
    expect(canMarkNoShow({ status: "PENDING", slotStart }, wibToUtc(MONDAY, "10:00"))).toBe(false);
  });
});

describe("tampilan", () => {
  it("shortName", () => {
    expect(shortName("Budi Santoso")).toBe("Budi S.");
    expect(shortName("  Rina  ")).toBe("Rina");
  });

  it("variabel WA booking", () => {
    const vars = bookingWaVars({ customerName: "Budi Santoso", plate: "AD1234XY", slotStart: wibToUtc(MONDAY, "09:00"), token: "t".repeat(43) });
    expect(vars).toMatchObject({ nama: "Budi", plat: "AD 1234 XY", hari_tanggal: "Senin, 14 Desember 2026", jam: "09.00" });
    expect(String(vars.link)).toMatch(/\/b\/t{43}$/);
  });

  it("file kalender memakai waktu UTC dan meloloskan karakter khusus", () => {
    const ics = buildIcs({
      uid: "B2612-0001@gbk",
      start: wibToUtc(MONDAY, "09:00"),
      minutes: 60,
      title: "Servis AD 1234 XY",
      description: "Ganti oli, tune up",
      location: "Jl. Contoh; Kartasura",
      url: "https://contoh/b/x",
      now: new Date("2026-12-13T00:00:00Z"),
    });
    expect(ics).toContain("DTSTART:20261214T020000Z");
    expect(ics).toContain("DTEND:20261214T030000Z");
    expect(ics).toContain("DESCRIPTION:Ganti oli\\, tune up");
    expect(ics).toContain("LOCATION:Jl. Contoh\\; Kartasura");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});

describe("jam buka untuk pesan WA", () => {
  it("jam tutup hari ini dan ringkasan jam buka", () => {
    expect(closingTimeOn(schedule, MONDAY)).toBe("16.00");
    expect(closingTimeOn(schedule, SUNDAY)).toBeNull();
    expect(openingHoursText(schedule)).toBe("Senin–Sabtu 08.00–16.00");
    const days = schedule.days.map((d, i) => (i === 6 ? { ...d, close: "14:00" } : d));
    expect(openingHoursText({ ...schedule, days })).toBe("Senin–Jumat 08.00–16.00, Sabtu 08.00–14.00");
  });
});
