import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateLong,
  formatDateRange,
  formatDateTime,
  formatTime,
  startOfDayWib,
  wibDateKey,
  wibToUtc,
} from "@/lib/date";

// 15 Des 2026 09.00 WIB = 02.00 UTC
const instant = new Date("2026-12-15T02:00:00Z");

describe("format tanggal WIB", () => {
  it("tanggal, jam, dan gabungan", () => {
    expect(formatDate(instant)).toBe("Sel, 15 Des 2026");
    expect(formatTime(instant)).toBe("09.00");
    expect(formatDateTime(instant)).toBe("Sel, 15 Des 2026 · 09.00 WIB");
    expect(formatDateLong(instant)).toBe("15 Desember 2026");
  });

  it("rentang memakai tanda hubung berspasi", () => {
    expect(formatDateRange(new Date("2026-12-01T05:00:00Z"), new Date("2026-12-31T05:00:00Z"))).toBe(
      "1 Des 2026 - 31 Des 2026",
    );
  });

  it("pergantian hari mengikuti WIB, bukan UTC", () => {
    // 31 Des 2026 18.00 UTC = 1 Jan 2027 01.00 WIB
    const late = new Date("2026-12-31T18:00:00Z");
    expect(wibDateKey(late)).toBe("2027-01-01");
    expect(startOfDayWib(late).toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });

  it("jam WIB ke instant UTC", () => {
    expect(wibToUtc("2026-12-15", "09:00").toISOString()).toBe("2026-12-15T02:00:00.000Z");
  });
});
