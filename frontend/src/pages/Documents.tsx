import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import ActionMenu from "../components/ActionMenu";
import Dialog from "../components/ConfirmDialog";
import Icon from "../components/Icon";
import NokolAutocomplete from "../components/NokolAutocomplete";
import PeriodFilter from "../components/PeriodFilter";
import RenameDialog from "../components/RenameDialog";
import { Clip, DocIcon, Empty, FileName, TableState } from "../components/ui";
import { MONTHS } from "../lib/files";
import { dayGroup, formatDate, formatStamp, officer } from "../lib/format";
import Messages from "../lib/Messages";
import Pager from "../lib/Pager";
import { ALL_TIME, toQuery } from "../lib/period";
import { useAction } from "../lib/useAction";
import { useTier } from "../lib/useTier";
import type { Category, DocumentRow, Paged, Role } from "../types";

const SIZE = 25;
const EMPTY = { q: "", category_id: "", nokol: "", nokolText: "", period: ALL_TIME };
/** Kunci urutan server, judul, kelas lebar kolom, dan tingkat layar terkecil yang menampilkannya (lihat useTier).
    Kategori lalu periode boleh hilang lebih dulu karena sudah ada di nama file. */
const COLUMNS = [
  ["filename", "Dokumen", "", 0], ["category", "Kategori", "c-cat", 3], ["period", "Periode Dokumen", "c-period", 2], ["nokol", "NOKOL", "c-nokol", 1],
  ["uploaded", "Waktu Upload", "c-time", 1], ["npp", "NPP Petugas", "c-npp", 1],
] as const;
type Sort = { key: string; order: "asc" | "desc" };

/** `history` diisi role pengguna bila dipakai sebagai halaman Riwayat Upload; `nokol` adalah filter awal dari tautan. */
export default function Documents({ history, nokol: initialNokol = "" }: { history?: Role; nokol?: string }) {
  // Operator hanya melihat unggahannya sendiri, jadi kolom petugas tidak perlu.
  const tier = useTier();
  const columns = COLUMNS.filter(([key, , , min]) => tier >= min && !(key === "npp" && history === "operator"));
  const [form, setForm] = useState({ ...EMPTY, nokol: initialNokol, nokolText: initialNokol });
  const [query, setQuery] = useState({ filters: form, page: 1 });
  const [sort, setSort] = useState<Sort | null>(null); // null = terbaru dulu
  const [rows, setRows] = useState<Paged<DocumentRow> | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const { error, notice, run } = useAction();
  const sequence = useRef(0);
  const [modal, setModal] = useState<{ kind: "detail" | "rename" | "delete"; doc: DocumentRow } | null>(null);

  const load = useCallback(async () => {
    const { q, category_id, nokol, period } = query.filters;
    const params = new URLSearchParams({ page: String(query.page), size: String(SIZE), ...toQuery(period) });
    for (const [key, value] of Object.entries({ q, category_id, nokol })) if (value.trim()) params.set(key, value.trim());
    if (history) params.set("history", "true");
    if (sort) { params.set("sort", sort.key); params.set("order", sort.order); }
    const ticket = ++sequence.current;
    const result = await api<Paged<DocumentRow>>(`/documents?${params}`);
    if (ticket === sequence.current) setRows(result); // jawaban untuk ketikan lama diabaikan
  }, [query, sort, history]);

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

  function download(id: string) {
    const link = document.createElement("a");
    link.href = `/api/documents/${id}/download`;
    link.download = "";
    link.click();
  }

  // Pesan berhasil tetap tampil setelah tabel dimuat ulang.
  const change = (action: () => Promise<unknown>, message: string) => run(async () => {
    try { await action(); } finally { await load(); }
    return message;
  });

  const { filters } = query;
  const filtered = !!(filters.q || filters.category_id || filters.nokol || filters.period.from || filters.period.to);
  // Kelompok hari hanya benar bila urutannya terbaru dulu; angka di pencarian mendahulukan NOKOL yang persis sama.
  const grouped = !!history && (sort ? sort.key === "uploaded" && sort.order === "desc" : !/(^|\s)\d+(\s|$)/.test(filters.q));

  return (
    <>
      <Messages error={rows ? error : ""} notice={notice} />
      <section className="panel">
        <form className="tools" onSubmit={(e) => e.preventDefault()} role="search">
          <div className="search"><Icon name="search" />
            <input className="in" type="search" maxLength={100} autoComplete="off" aria-label="Cari nama file, perusahaan, atau NOKOL"
              placeholder="Cari nama file, perusahaan, atau NOKOL" value={form.q} onChange={(e) => setForm({ ...form, q: e.target.value })} />
          </div>
          <select className="in" aria-label="Kategori" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
            <option value="">Semua kategori</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
          </select>
          {/* Filter NOKOL hanya menerima angka; nama perusahaan dipakai untuk memilih dari daftar. */}
          <NokolAutocomplete label="NOKOL" compact value={form.nokolText}
            onChange={(text) => setForm((f) => ({ ...f, nokolText: text, nokol: /^\d*$/.test(text.trim()) ? text.trim() : "" }))} />
          <PeriodFilter label="Tanggal Upload" value={form.period} onChange={(period) => setForm((f) => ({ ...f, period }))} />
          <button type="button" className="btn quiet" disabled={!filtered && !form.nokolText} onClick={() => setForm(EMPTY)}>Reset</button>
        </form>

        <table className="docs">
          <thead><tr>
            {columns.map(([key, title, width]) => (
              <th key={key} className={width} aria-sort={sort?.key === key ? (sort.order === "asc" ? "ascending" : "descending") : undefined}>
                <button type="button" className="sort" onClick={() => toggleSort(key)}>
                  {title}<Icon name={sort?.key === key ? (sort.order === "asc" ? "up" : "down") : "sort"} />
                </button>
              </th>
            ))}
            <th className="act">Aksi</th>
          </tr></thead>
          <tbody>
            {!rows && <TableState cols={columns.length + 1} failed={!!error} onRetry={() => run(load)} />}
            {rows?.items.map((d, i) => {
              const group = grouped ? dayGroup(d.uploaded_at) : "";
              const by = officer(d);
              return (
                <Fragment key={d.id}>
                  {group && (i === 0 || dayGroup(rows.items[i - 1].uploaded_at) !== group) && <tr className="day"><td colSpan={columns.length + 1}>{group}</td></tr>}
                  <tr className="row">
                    <td><div className="filecell">
                      <button type="button" className="docbtn" title="Lihat detail" aria-label={`Lihat detail ${d.filename}`}
                        onClick={() => setModal({ kind: "detail", doc: d })}><DocIcon filename={d.filename} /></button>
                      <div>
                      <FileName name={d.filename} />
                      {tier === 0 && <span className="small muted clip">{formatDate(d.uploaded_at)}{history !== "operator" && `, ${by.text}`}</span>}
                    </div></div></td>
                    {columns.slice(1).map(([key]) => <td key={key}>{{
                      category: <span className="tag t clip" title={d.category}>{d.category}</span>,
                      period: `${MONTHS[d.month - 1]} ${d.year}`,
                      nokol: <span className="num clip" title={d.nokol}>{d.nokol}</span>,
                      uploaded: formatDate(d.uploaded_at),
                      npp: <Clip text={by.text} title={by.title} />,
                    }[key as string]}</td>)}
                    <td className="act">
                      {history ? (
                        <ActionMenu label={`Aksi untuk ${d.filename}`} actions={[
                          { label: "Ubah penamaan", icon: "edit", run: () => setModal({ kind: "rename", doc: d }) },
                          { label: "Unduh", icon: "download", run: () => download(d.id) },
                          { label: "Hapus data", icon: "trash", danger: true, run: () => setModal({ kind: "delete", doc: d }) },
                        ]} />
                      ) : <a className="btn quiet icon sm" href={`/api/documents/${d.id}/download`} download title="Unduh" aria-label={`Unduh ${d.filename}`}><Icon name="download" /></a>}
                    </td>
                  </tr>
                </Fragment>
              );
            })}
            {rows && !rows.items.length && (
              <tr><td colSpan={columns.length + 1}>{filtered
                ? <Empty icon="search" title="Tidak ada dokumen yang cocok" action={<button className="btn" onClick={() => setForm(EMPTY)}>Reset filter</button>} />
                : <Empty icon="folder" title={history ? "Belum ada yang diupload" : "Belum ada dokumen"} action={history && <a className="btn" href="#/upload">Upload dokumen</a>} />}</td></tr>
            )}
          </tbody>
        </table>
        {rows && <Pager page={query.page} size={SIZE} total={rows.total} unit="dokumen" onPage={(page) => {
          setQuery((q) => ({ ...q, page }));
          document.getElementById("main")?.scrollTo(0, 0);
        }} />}
      </section>

      {modal?.kind === "detail" && (
        <Dialog title="Detail dokumen" onClose={() => setModal(null)}>
          <dl className="kv">
            <dt>Nama file</dt><dd className="wrap">{modal.doc.filename}</dd>
            <dt>Kategori</dt><dd>{modal.doc.category}</dd>
            <dt>Periode</dt><dd>{MONTHS[modal.doc.month - 1]} {modal.doc.year}</dd>
            <dt>NOKOL</dt><dd>{modal.doc.nokol} - {modal.doc.company}</dd>
            <dt>Waktu upload</dt><dd>{formatStamp(modal.doc.uploaded_at)}</dd>
            <dt>Petugas</dt><dd>{[modal.doc.uploaded_by_npp, modal.doc.uploaded_by].filter(Boolean).join(" - ")}</dd>
          </dl>
        </Dialog>
      )}
      {modal?.kind === "rename" && (
        <RenameDialog document={modal.doc} categories={categories} onClose={() => setModal(null)}
          onSaved={(filename) => { setModal(null); change(async () => undefined, `Nama disimpan: ${filename}`); }} />
      )}
      {modal?.kind === "delete" && (
        <Dialog title="Hapus data ini?" confirmLabel="Hapus" delay={5} onClose={() => setModal(null)}
          onConfirm={() => change(() => api(`/documents/${modal.doc.id}`, { method: "DELETE" }), `${modal.doc.filename} dihapus`)}>
          <div className="filecell"><DocIcon filename={modal.doc.filename} /><b className="wrap">{modal.doc.filename}</b></div>
          <p>Data hilang dari Riwayat Upload dan Dokumen untuk semua pengguna. Filenya dipindahkan ke folder _TERHAPUS, tidak dimusnahkan.</p>
        </Dialog>
      )}
    </>
  );
}
