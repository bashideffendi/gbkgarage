import { describe, expect, it } from "vitest";
import { NAV_GROUPS, NAV_ITEMS, navForRole, navGroupsForRole } from "@/components/admin/nav";

describe("navigasi dashboard", () => {
  it("setiap menu masuk tepat satu kelompok", () => {
    const grouped = NAV_GROUPS.flatMap((g) => g.hrefs as readonly string[]);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped].sort()).toEqual(NAV_ITEMS.map((i) => i.href).sort());
  });

  it("kelompok mengikuti izin peran dan tidak ada kelompok kosong", () => {
    for (const role of ["OWNER", "ADMIN", "MEKANIK"] as const) {
      const groups = navGroupsForRole(role);
      expect(groups.every((g) => g.items.length > 0)).toBe(true);
      expect(groups.flatMap((g) => g.items).length).toBe(navForRole(role).length);
    }
    expect(navGroupsForRole("MEKANIK").some((g) => g.id === "biz" && g.items.some((i) => i.href === "/admin/keuangan"))).toBe(false);
  });
});
