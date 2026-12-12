import { describe, expect, it } from "vitest";
import { diffFields } from "@/lib/audit";
import { assertCan, can, ForbiddenError, PERMISSIONS, UnauthorizedError, type AuthUser } from "@/lib/rbac";
import { buildMediaKey, MAX_IMAGE_BYTES, validateImageUpload } from "@/lib/storage";

const user = (role: AuthUser["role"]): AuthUser => ({ id: "u1", name: "U", email: "u@x.test", role });

describe("rbac", () => {
  it("data sensitif hanya untuk OWNER (CLAUDE.md aturan 6)", () => {
    for (const permission of ["cost.read", "finance.read", "audit.read", "users.manage"] as const) {
      expect(can("OWNER", permission)).toBe(true);
      expect(can("ADMIN", permission)).toBe(false);
      expect(can("MEKANIK", permission)).toBe(false);
    }
  });

  it("MEKANIK tidak mengelola pelanggan atau pengaturan", () => {
    expect(can("MEKANIK", "customer.read")).toBe(false);
    expect(can("MEKANIK", "settings.business")).toBe(false);
    expect(can("MEKANIK", "dashboard.view")).toBe(true);
  });

  it("setiap izin minimal dimiliki OWNER", () => {
    for (const roles of Object.values(PERMISSIONS)) expect(roles).toContain("OWNER");
  });

  it("assertCan melempar error yang tepat", () => {
    expect(() => assertCan(null, "dashboard.view")).toThrow(UnauthorizedError);
    expect(() => assertCan(user("ADMIN"), "audit.read")).toThrow(ForbiddenError);
    expect(() => assertCan(user("OWNER"), "audit.read")).not.toThrow();
  });
});

describe("validasi upload foto", () => {
  it("menerima WebP/JPEG ≤ 200 KB", () => {
    expect(validateImageUpload("image/webp", 150_000)).toBeNull();
    expect(validateImageUpload("image/jpeg", MAX_IMAGE_BYTES)).toBeNull();
  });

  it("menolak tipe lain, ukuran nol, dan ukuran berlebih", () => {
    expect(validateImageUpload("image/png", 1000)).toMatch(/WebP atau JPEG/);
    expect(validateImageUpload("image/webp", 0)).not.toBeNull();
    expect(validateImageUpload("image/webp", MAX_IMAGE_BYTES + 1)).toMatch(/200 KB/);
  });

  it("kunci objek per jenis/tahun/bulan", () => {
    const key = buildMediaKey({
      kind: "INSPECTION",
      variant: "THUMB",
      id: "abc",
      contentType: "image/webp",
      now: new Date("2026-03-05T00:00:00Z"),
    });
    expect(key).toBe("inspection/2026/03/abc-thumb.webp");
  });
});

describe("diffFields", () => {
  it("hanya field yang berubah", () => {
    expect(diffFields({ a: 1, b: "x", c: [1] }, { a: 1, b: "y", c: [1], d: true })).toEqual({
      b: ["x", "y"],
      d: [null, true],
    });
  });
});
