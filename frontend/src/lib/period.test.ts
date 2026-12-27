import { describe, expect, it } from "vitest";
import { preset, toQuery } from "./period";

describe("periode tanggal upload", () => {
  const today = new Date(2026, 0, 15);

  it("menghitung preset melewati pergantian tahun", () => {
    expect(preset("Bulan lalu", today)).toMatchObject({ from: "2025-12-01", to: "2025-12-31" });
    expect(preset("3 bulan terakhir", today)).toMatchObject({ from: "2025-11-01", to: "2026-01-15" });
    expect(preset("Tahun lalu", today)).toMatchObject({ from: "2025-01-01", to: "2025-12-31" });
    expect(preset("Semua waktu", today)).toMatchObject({ from: "", to: "" });
  });

  it("menyertakan seluruh hari terakhir", () => {
    const q = toQuery({ label: "", from: "2026-03-05", to: "2026-03-05" });
    expect(new Date(q.uploaded_before).getTime() - new Date(q.uploaded_from).getTime()).toBe(24 * 60 * 60 * 1000);
    expect(toQuery({ label: "", from: "", to: "" })).toEqual({});
  });
});
