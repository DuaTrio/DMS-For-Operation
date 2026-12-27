import { describe, expect, it } from "vitest";
import { calendarCells, describe as summary, monthRange, parseInput, pickDay, preset, toInput, toQuery } from "./period";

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

describe("kalender", () => {
  it("menyusun bulan dengan Senin di kolom pertama", () => {
    const cells = calendarCells(2026, 11); // 1 Desember 2026 hari Selasa
    expect(cells.slice(0, 2)).toEqual([null, "2026-12-01"]);
    expect(cells).toHaveLength(32);
    expect(monthRange(2028, 1)).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });

  it("memilih rentang dengan dua klik", () => {
    const start = pickDay({ from: "", to: "" }, "2026-12-10");
    expect(start).toEqual({ from: "2026-12-10", to: "" });
    expect(pickDay(start, "2026-12-12")).toEqual({ from: "2026-12-10", to: "2026-12-12" });
    expect(pickDay(start, "2026-12-01")).toEqual({ from: "2026-12-01", to: "" });
    expect(pickDay({ from: "2026-12-10", to: "2026-12-12" }, "2026-12-20")).toEqual({ from: "2026-12-20", to: "" });
  });

  it("membaca tanggal DD/MM/YYYY dan menolak yang tidak ada", () => {
    expect(parseInput("31/12/2026")).toBe("2026-12-31");
    expect(parseInput("31/02/2026")).toBeNull();
    expect(parseInput("1/2/2026")).toBeNull();
    expect(toInput("2026-12-01")).toBe("01/12/2026");
    expect(summary({ from: "2026-12-01", to: "2026-12-31" })).toBe("01 Des 2026 – 31 Des 2026");
  });
});
