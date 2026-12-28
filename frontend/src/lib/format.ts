import type { DocumentRow } from "../types";

const SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const pad = (n: number) => String(n).padStart(2, "0");

export const formatNumber = (n: number) => n.toLocaleString("id-ID");

/** "27 Des 2026, 20.14" menurut jam komputer pengguna; server mengirim UTC. */
export function formatStamp(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${SHORT[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}.${pad(d.getMinutes())}`;
}

/** "27 Des 2026", tanpa jam. */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

/** Kelompok waktu upload. Tanggal persisnya sudah ada di tiap baris, jadi tidak diulang di sini. */
export function dayGroup(iso: string, now = new Date()): string {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
  const age = day(now) - day(new Date(iso));
  return age <= 0 ? "Hari ini" : age === 1 ? "Kemarin" : age < 7 ? "7 hari terakhir" : "Sebelumnya";
}

/** NPP petugas. Akun lama tanpa NPP memakai nama, dan tooltip menyebutkannya. */
export function officer({ uploaded_by, uploaded_by_npp }: Pick<DocumentRow, "uploaded_by" | "uploaded_by_npp">) {
  return uploaded_by_npp ? { text: uploaded_by_npp, title: uploaded_by } : { text: uploaded_by, title: `${uploaded_by} (NPP belum tersedia)` };
}

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
