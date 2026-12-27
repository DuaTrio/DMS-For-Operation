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

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-01" menjadi "01/12/2026". */
export const toInput = (iso: string) => (iso ? iso.split("-").reverse().join("/") : "");

/** Membaca "DD/MM/YYYY"; null bila belum lengkap atau tanggalnya tidak ada (mis. 31/02). */
export function parseInput(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const [, d, m, y] = match.map(Number);
  const date = new Date(y, m - 1, d);
  return y >= 2000 && y <= 2099 && date.getMonth() === m - 1 && date.getDate() === d ? isoDay(date) : null;
}

/** Menyisipkan "/" sambil pengguna mengetik angka. */
export const maskInput = (text: string) =>
  [text.replace(/\D/g, "").slice(0, 2), text.replace(/\D/g, "").slice(2, 4), text.replace(/\D/g, "").slice(4, 8)].filter(Boolean).join("/");

export function describe({ from, to }: { from: string; to: string }): string {
  const short = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return `${pad(d)} ${["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"][m - 1]} ${y}`;
  };
  if (from && from === to) return short(from);
  if (from && to) return `${short(from)} – ${short(to)}`;
  return from ? `Sejak ${short(from)}` : to ? `Sampai ${short(to)}` : "Semua waktu";
}

/** Sel kalender satu bulan, Senin di kolom pertama; null untuk sel kosong di awal. */
export function calendarCells(year: number, month: number): (string | null)[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => isoDay(new Date(year, month, i + 1)))];
}

export const monthRange = (year: number, month: number) =>
  ({ from: isoDay(new Date(year, month, 1)), to: isoDay(new Date(year, month + 1, 0)) });

/** Klik pertama menentukan awal, klik kedua akhir. Klik sebelum awal, atau setelah rentang lengkap, mulai lagi. */
export function pickDay({ from, to }: { from: string; to: string }, day: string) {
  return !from || to || day < from ? { from: day, to: "" } : { from, to: day };
}
