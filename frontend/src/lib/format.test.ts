import { describe, expect, it } from "vitest";
import { dayGroup, formatStamp, initials, officer } from "./format";

const local = (...a: [number, number, number, number, number]) => new Date(...a).toISOString();

describe("waktu upload", () => {
  it("menampilkan tanggal dan jam lokal dalam satu baris", () => {
    expect(formatStamp(local(2026, 11, 27, 20, 14))).toBe("27 Des 2026, 20.14");
    expect(formatStamp(local(2026, 0, 3, 7, 5))).toBe("3 Jan 2026, 07.05");
  });
  it("mengelompokkan menurut hari kalender, bukan selisih 24 jam", () => {
    const now = new Date(2026, 11, 27, 0, 30);
    expect(dayGroup(local(2026, 11, 27, 0, 1), now)).toBe("Hari ini");
    expect(dayGroup(local(2026, 11, 26, 23, 59), now)).toBe("Kemarin");
    expect(dayGroup(local(2026, 11, 21, 8, 0), now)).toBe("7 hari terakhir");
    expect(dayGroup(local(2026, 11, 20, 23, 59), now)).toBe("Sebelumnya");
  });
});

describe("petugas", () => {
  it("memakai NPP, dan nama hanya bila NPP tidak ada", () => {
    expect(officer({ uploaded_by: "Rani", uploaded_by_npp: "20418" })).toEqual({ text: "20418", title: "Rani" });
    expect(officer({ uploaded_by: "Rani", uploaded_by_npp: null }).text).toBe("Rani");
    expect(officer({ uploaded_by: "Rani", uploaded_by_npp: null }).title).toContain("NPP belum tersedia");
  });
  it("membuat inisial", () => expect(initials(" Bagas  Wicaksono Putra ")).toBe("BW"));
});
