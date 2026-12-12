import { describe, expect, it } from "vitest";
import { generateToken, isTokenExpired, isTokenShape } from "@/lib/token";
import { buildWaLink, extractVariables, isWaDryRun, renderTemplate, validateTemplate } from "@/lib/wa";

describe("token", () => {
  it("panjang ≥ 32 karakter, base64url, dan acak", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).toHaveLength(43);
    expect(isTokenShape(a)).toBe(true);
    expect(a).not.toBe(b);
  });

  it("menolak bentuk yang salah", () => {
    expect(isTokenShape("pendek")).toBe(false);
    expect(isTokenShape(`${"a".repeat(42)}!`)).toBe(false);
  });

  it("masa berlaku", () => {
    const now = new Date("2026-12-15T00:00:00Z");
    expect(isTokenExpired(null, now)).toBe(false);
    expect(isTokenExpired(new Date("2026-12-14T00:00:00Z"), now)).toBe(true);
    expect(isTokenExpired(new Date("2026-12-16T00:00:00Z"), now)).toBe(false);
  });
});

describe("template WA", () => {
  const template = "Halo {nama}, servis {plat} pukul {jam} WIB. Detail: {link}";

  it("mengambil variabel tanpa duplikat", () => {
    expect(extractVariables(`${template} {nama}`)).toEqual(["nama", "plat", "jam", "link"]);
  });

  it("menolak variabel yang tidak dikenal", () => {
    expect(validateTemplate(template, ["nama", "plat", "jam", "link"])).toEqual({ ok: true, unknown: [] });
    expect(validateTemplate("Halo {namaa}", ["nama"])).toEqual({ ok: false, unknown: ["namaa"] });
  });

  it("mengisi variabel dan melaporkan yang kosong", () => {
    const { text, missing } = renderTemplate(template, { nama: "Budi", plat: "AD 1234 XY", jam: "09.00" });
    expect(text).toBe("Halo Budi, servis AD 1234 XY pukul 09.00 WIB. Detail: {link}");
    expect(missing).toEqual(["link"]);
  });

  it("membuat link wa.me dengan nomor 62 dan teks ter-encode", () => {
    expect(buildWaLink("0812-3456-7890", "Halo & terima kasih")).toBe(
      "https://wa.me/6281234567890?text=Halo%20%26%20terima%20kasih",
    );
    expect(buildWaLink("0271-123456", "x")).toBeNull();
  });

  it("dry run aktif kecuali WA_DRY_RUN=false", () => {
    expect(isWaDryRun({})).toBe(true);
    expect(isWaDryRun({ WA_DRY_RUN: "true" })).toBe(true);
    expect(isWaDryRun({ WA_DRY_RUN: "false" })).toBe(false);
  });
});
