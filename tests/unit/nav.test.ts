import { describe, expect, it } from "vitest";
import { NAV_GROUPS, NAV_ITEMS, NAV_PARENT, isNavActive, mobileTabsForRole, navForRole, navGroupsForRole } from "@/components/admin/nav";

describe("navigasi dashboard", () => {
  it("setiap menu masuk tepat satu kelompok, atau dibuka dari menu induknya", () => {
    const grouped = NAV_GROUPS.flatMap((g) => g.hrefs as readonly string[]);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped, ...Object.keys(NAV_PARENT)].sort()).toEqual(NAV_ITEMS.map((i) => i.href).sort());
    expect(Object.values(NAV_PARENT).every((p) => grouped.includes(p))).toBe(true);
  });

  it("kelompok mengikuti izin peran dan tidak ada kelompok kosong", () => {
    for (const role of ["OWNER", "ADMIN", "MEKANIK"] as const) {
      const groups = navGroupsForRole(role);
      expect(groups.every((g) => g.items.length > 0)).toBe(true);
      expect(groups.flatMap((g) => g.items).length).toBe(navForRole(role).filter((i) => !(i.href in NAV_PARENT)).length);
    }
    expect(navGroupsForRole("MEKANIK").some((g) => g.id === "biz" && g.items.some((i) => i.href === "/admin/keuangan"))).toBe(false);
  });

  it("tab bar HP: maksimal 4 tab, semuanya boleh diakses peran itu", () => {
    for (const role of ["OWNER", "ADMIN", "MEKANIK"] as const) {
      const tabs = mobileTabsForRole(role);
      const allowed = navForRole(role).map((i) => i.href);
      expect(tabs.length).toBeGreaterThan(0);
      expect(tabs.length).toBeLessThanOrEqual(4);
      expect(tabs.every((t) => allowed.includes(t.href))).toBe(true);
    }
    const mekanik = mobileTabsForRole("MEKANIK").map((t) => t.href);
    expect(mekanik).toContain("/admin/mekanik");
    expect(mekanik).not.toContain("/admin/booking");
    expect(mobileTabsForRole("OWNER").map((t) => t.href)).toEqual(["/admin", "/admin/booking", "/admin/bengkel", "/admin/nota"]);
  });

  it("menu aktif: Hari Ini hanya di /admin, menu lain termasuk halaman turunannya", () => {
    expect(isNavActive("/admin", "/admin")).toBe(true);
    expect(isNavActive("/admin/nota/abc", "/admin")).toBe(false);
    expect(isNavActive("/admin/nota/abc", "/admin/nota")).toBe(true);
    expect(isNavActive("/admin/notifikasi", "/admin/nota")).toBe(false);
    // Halaman tanpa menu sendiri menandai menu induknya.
    expect(isNavActive("/admin/supplier/abc", "/admin/pembelian")).toBe(true);
    expect(isNavActive("/admin/audit", "/admin/pengaturan")).toBe(true);
    expect(isNavActive("/admin/audit", "/admin")).toBe(false);
  });
});
