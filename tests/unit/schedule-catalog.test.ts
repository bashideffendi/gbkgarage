import { describe, expect, it } from "vitest";
import { formatDuration } from "@/lib/date";
import { databaseUrl, isDbUnreachableAtBuild } from "@/lib/db";
import { groupByCategory } from "@/modules/catalog/queries";
import { breakRows, dayListLabel, openingHoursRows } from "@/modules/settings/schedule-format";
import { schedule } from "../../prisma/seed/sample/settings";

describe("format jam buka", () => {
  it("rentang hari mulai Senin, Minggu di akhir", () => {
    expect(dayListLabel([1, 2, 3, 4, 6])).toBe("Senin - Kamis, Sabtu");
    expect(dayListLabel([6, 0])).toBe("Sabtu, Minggu");
    expect(dayListLabel([5])).toBe("Jumat");
  });

  it("jam buka dan istirahat dari jadwal contoh", () => {
    expect(openingHoursRows(schedule)).toEqual([
      { label: "Senin - Sabtu", value: "08.00 - 16.00" },
      { label: "Minggu", value: "Tutup" },
    ]);
    expect(breakRows(schedule)).toEqual([
      { label: "Senin - Kamis, Sabtu", value: "12.00 - 13.00" },
      { label: "Jumat", value: "11.30 - 13.00" },
    ]);
  });
});

describe("katalog dan durasi", () => {
  it("durasi pekerjaan", () => {
    expect(formatDuration(30)).toBe("30 menit");
    expect(formatDuration(60)).toBe("1 jam");
    expect(formatDuration(90)).toBe("1,5 jam");
    expect(formatDuration(135)).toBe("2 jam 15 menit");
  });

  it("kelompok kategori mengikuti urutan pertama muncul", () => {
    const groups = groupByCategory([
      { category: "Mesin", n: 1 },
      { category: "Rem", n: 2 },
      { category: "Mesin", n: 3 },
    ]);
    expect(groups.map((g) => [g.category, g.items.map((i) => i.n)])).toEqual([
      ["Mesin", [1, 3]],
      ["Rem", [2]],
    ]);
  });

  it("DB dilewati hanya saat build dengan host privat Railway", () => {
    const build = "phase-production-build";
    expect(isDbUnreachableAtBuild({ NEXT_PHASE: build, DATABASE_URL: "postgresql://u:p@postgres.railway.internal:5432/railway" })).toBe(true);
    expect(isDbUnreachableAtBuild({ NEXT_PHASE: build, DATABASE_URL: "postgresql://u:p@localhost:5432/gbk_test" })).toBe(false);
    expect(isDbUnreachableAtBuild({ DATABASE_URL: "postgresql://u:p@postgres.railway.internal:5432/railway" })).toBe(false);
    // Dengan URL publik, build membaca DB sungguhan (D122); di runtime tetap jaringan privat.
    const railway = { DATABASE_URL: "postgresql://u:p@postgres.railway.internal:5432/railway", DATABASE_PUBLIC_URL: "postgresql://u:p@x.proxy.rlwy.net:12345/railway" };
    expect(isDbUnreachableAtBuild({ ...railway, NEXT_PHASE: build })).toBe(false);
    expect(databaseUrl({ ...railway, NEXT_PHASE: build })).toBe(railway.DATABASE_PUBLIC_URL);
    expect(databaseUrl(railway)).toBe(railway.DATABASE_URL);
  });
});
