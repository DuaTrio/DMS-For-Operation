import { MONTHS } from "../lib/files";
import type { Category } from "../types";
import NokolAutocomplete from "./NokolAutocomplete";
import type { Parts } from "./NameParts";

export interface NameValue { category_id: string; month: string; year: string; nokol: string; label: string }

export const toParts = (v: NameValue, categories: Category[], company: string): Parts => ({
  category: categories.find((c) => String(c.id) === v.category_id)?.code, nokol: /^\d+$/.test(v.nokol.trim()) ? v.nokol.trim() : "",
  month: Number(v.month), year: Number(v.year), company, label: v.label.trim(),
});

/** Lima isian pembentuk nama file, dipakai saat upload dan saat mengubah penamaan. */
export default function NameFields({ value, onChange, categories }: {
  value: NameValue; onChange: (v: NameValue) => void; categories: Category[];
}) {
  const set = (change: Partial<NameValue>) => onChange({ ...value, ...change });
  const now = new Date().getFullYear();
  const years = [...new Set([...Array.from({ length: 8 }, (_, i) => now + 2 - i), Number(value.year)])].filter(Boolean).sort((a, b) => b - a);
  return (
    <>
      <label className="field"><span>Jenis file</span>
        <select className="in" data-part="Jenis" value={value.category_id} onChange={(e) => set({ category_id: e.target.value })}>
          <option value="">Pilih</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
        </select>
      </label>
      <label className="field"><span>Bulan</span>
        <select className="in" value={value.month} onChange={(e) => set({ month: e.target.value })}>
          <option value="">Pilih</option>
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </label>
      <label className="field"><span>Tahun</span>
        <select className="in" value={value.year} onChange={(e) => set({ year: e.target.value })}>
          <option value="">Pilih</option>
          {years.map((y) => <option key={y}>{y}</option>)}
        </select>
      </label>
      <NokolAutocomplete label="NOKOL" value={value.nokol} onChange={(nokol) => set({ nokol })} />
      <label className="field"><span>Keterangan <span className="opt">opsional</span></span>
        <input className="in" maxLength={60} placeholder="mis. gelombang 2" value={value.label} onChange={(e) => set({ label: e.target.value })} />
      </label>
    </>
  );
}
