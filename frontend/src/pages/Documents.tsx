import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import NokolAutocomplete from "../components/NokolAutocomplete";
import PeriodFilter from "../components/PeriodFilter";
import { MONTHS } from "../lib/files";
import Messages from "../lib/Messages";
import Pager from "../lib/Pager";
import { ALL_TIME, toQuery } from "../lib/period";
import { useAction } from "../lib/useAction";
import type { Category, DocumentRow, Paged } from "../types";

const SIZE = 25;
const EMPTY = { q: "", category_id: "", nokol: "", nokolText: "", period: ALL_TIME };
const COLUMNS = [
  ["filename", "Nama File"], ["category", "Jenis"], ["period", "Periode"], ["nokol", "NOKOL"],
  ["company", "Perusahaan"], ["uploaded", "Diupload"], ["uploader", "Petugas"],
] as const;
type Sort = { key: string; order: "asc" | "desc" };

export default function Documents() {
  const [form, setForm] = useState(EMPTY);
  const [query, setQuery] = useState({ filters: EMPTY, page: 1 });
  const [sort, setSort] = useState<Sort | null>(null); // null = terbaru dulu
  const [rows, setRows] = useState<Paged<DocumentRow> | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const { error, notice, run } = useAction();
  const sequence = useRef(0);

  const load = useCallback(async () => {
    const { q, category_id, nokol, period } = query.filters;
    const params = new URLSearchParams({ page: String(query.page), size: String(SIZE), ...toQuery(period) });
    for (const [key, value] of Object.entries({ q, category_id, nokol })) if (value.trim()) params.set(key, value.trim());
    if (sort) { params.set("sort", sort.key); params.set("order", sort.order); }
    const ticket = ++sequence.current;
    const result = await api<Paged<DocumentRow>>(`/documents?${params}`);
    if (ticket === sequence.current) setRows(result); // jawaban untuk ketikan lama diabaikan
  }, [query, sort]);

  useEffect(() => { api<Category[]>("/categories").then(setCategories).catch(() => undefined); }, []);
  useEffect(() => { run(load); }, [load]);

  // Hasil diperbarui sendiri sesaat setelah pengguna berhenti mengetik atau memilih filter.
  useEffect(() => {
    const timer = setTimeout(() => setQuery((old) => {
      const same = (["q", "category_id", "nokol", "period"] as const).every((k) => old.filters[k] === form[k]);
      return same ? old : { filters: form, page: 1 };
    }), 250);
    return () => clearTimeout(timer);
  }, [form]);

  // Klik judul: naik, lalu turun, lalu kembali ke urutan terbaru.
  function toggleSort(key: string) {
    setSort((s) => (s?.key !== key ? { key, order: "asc" } : s.order === "asc" ? { key, order: "desc" } : null));
    setQuery((q) => ({ ...q, page: 1 }));
  }

  const filtered = !!(query.filters.q || query.filters.category_id || query.filters.nokol || query.filters.period.from || query.filters.period.to);

  return (
    <>
      <Messages error={error} notice={notice} />
      <form className="card row filters" onSubmit={(e) => e.preventDefault()} role="search">
        <label className="field grow">Cari nama file, perusahaan, atau NOKOL
          <input type="search" maxLength={100} autoComplete="off" placeholder="Ketik untuk mencari, mis. sinar setoran"
            value={form.q} onChange={(e) => setForm({ ...form, q: e.target.value })} />
        </label>
        <label className="field">Jenis file
          <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
            <option value="">Semua</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
          </select>
        </label>
        {/* Filter NOKOL hanya menerima angka; nama perusahaan dipakai untuk memilih dari daftar. */}
        <NokolAutocomplete label="NOKOL" value={form.nokolText}
          onChange={(text) => setForm((f) => ({ ...f, nokolText: text, nokol: /^\d*$/.test(text.trim()) ? text.trim() : "" }))} />
        <PeriodFilter label="Tanggal Upload" value={form.period} onChange={(period) => setForm((f) => ({ ...f, period }))} />
        <button type="button" onClick={() => setForm({ ...EMPTY })}>Reset</button>
      </form>

      {rows && (
        <div className="card">
          <p className="mute" role="status">{rows.total} dokumen</p>
          <div className="wrap">
            <table>
              <thead><tr>
                {COLUMNS.map(([key, title]) => (
                  <th key={key} aria-sort={sort?.key === key ? (sort.order === "asc" ? "ascending" : "descending") : undefined}>
                    <button type="button" className="sort" onClick={() => toggleSort(key)}>
                      {title}<span aria-hidden="true">{sort?.key === key ? (sort.order === "asc" ? "▲" : "▼") : "↕"}</span>
                    </button>
                  </th>
                ))}
                <th>Aksi</th>
              </tr></thead>
              <tbody>
                {rows.items.map((d) => (
                  <tr key={d.id}>
                    <td className="filename">{d.filename}</td>
                    <td>{d.category}</td>
                    <td>{MONTHS[d.month - 1]} {d.year}</td>
                    <td>{d.nokol}</td>
                    <td>{d.company}</td>
                    <td>{new Date(d.uploaded_at).toLocaleDateString("id-ID")}</td>
                    <td>{d.uploaded_by}</td>
                    <td><a className="btn" href={`/api/documents/${d.id}/download`} download aria-label={`Unduh ${d.filename}`}>Unduh</a></td>
                  </tr>
                ))}
                {!rows.items.length && <tr><td colSpan={COLUMNS.length + 1}>{filtered
                  ? "Tidak ada dokumen yang cocok. Ubah atau reset filter."
                  : "Belum ada dokumen yang bisa Anda lihat."}</td></tr>}
              </tbody>
            </table>
          </div>
          <Pager page={query.page} size={SIZE} total={rows.total} onPage={(page) => setQuery((q) => ({ ...q, page }))} />
        </div>
      )}
    </>
  );
}
