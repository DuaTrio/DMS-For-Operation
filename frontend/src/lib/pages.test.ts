import { describe, expect, it } from "vitest";
import { menusFor } from "./pages";

describe("menu per role", () => {
  it("sesuai hak akses tiap role", () => {
    expect(menusFor("admin")).toEqual(["Upload Documents", "Dokumen", "Master NOKOL", "Kategori", "Pengguna"]);
    expect(menusFor("operator")).toEqual(["Upload Documents", "Dokumen", "Master NOKOL"]);
    expect(menusFor("viewer")).toEqual(["Dokumen"]);
  });
});
