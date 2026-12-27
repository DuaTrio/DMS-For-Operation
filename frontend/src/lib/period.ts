/** Rentang tanggal upload. Tanggal berbentuk YYYY-MM-DD menurut jam komputer pengguna; "" berarti tanpa batas. */
export interface Period { label: string; from: string; to: string }

export const ALL_TIME: Period = { label: "Semua waktu", from: "", to: "" };

export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const PRESETS = [
  "Semua waktu", "Bulan ini", "Bulan lalu", "3 bulan terakhir", "6 bulan terakhir", "Tahun ini", "Tahun lalu",
] as const;

export function preset(name: (typeof PRESETS)[number], today = new Date()): Period {
  const y = today.getFullYear(), m = today.getMonth();
  const range = (from: Date, to: Date): Period => ({ label: name, from: isoDay(from), to: isoDay(to) });
  switch (name) {
    case "Bulan ini": return range(new Date(y, m, 1), today);
    case "Bulan lalu": return range(new Date(y, m - 1, 1), new Date(y, m, 0));
    case "3 bulan terakhir": return range(new Date(y, m - 2, 1), today); // termasuk bulan berjalan
    case "6 bulan terakhir": return range(new Date(y, m - 5, 1), today);
    case "Tahun ini": return range(new Date(y, 0, 1), today);
    case "Tahun lalu": return range(new Date(y - 1, 0, 1), new Date(y - 1, 11, 31));
    default: return ALL_TIME;
  }
}

/** Parameter API: awal hari "dari" (inklusif) sampai awal hari setelah "sampai" (eksklusif), dalam waktu lokal. */
export function toQuery({ from, to }: Period): Record<string, string> {
  const start = (day: string, plus = 0) => {
    const [y, m, d] = day.split("-").map(Number);
    return new Date(y, m - 1, d + plus).toISOString();
  };
  return { ...(from && { uploaded_from: start(from) }), ...(to && { uploaded_before: start(to, 1) }) };
}
