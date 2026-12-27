import { FormEvent, useEffect, useRef, useState } from "react";
import { api, errorText } from "../api";
import { MONTHS } from "../lib/files";
import type { Category, DocumentRow } from "../types";
import NokolAutocomplete from "./NokolAutocomplete";

/** Nama file disusun server dari isian ini, sama seperti saat upload. */
export default function RenameDialog({ document: doc, categories, onClose, onSaved }: {
  document: DocumentRow; categories: Category[]; onClose: () => void; onSaved: (filename: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState({ category_id: doc.category_id, month: doc.month, year: doc.year, nokol: doc.nokol, label: doc.label });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const set = (change: Partial<typeof value>) => setValue((v) => ({ ...v, ...change }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<{ filename: string }>(`/documents/${doc.id}`, { method: "PATCH", json: value });
      onSaved(result.filename);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="rename" onClose={onClose} aria-label="Ubah penamaan">
      <h3>Ubah penamaan</h3>
      <p className="mute filename">{doc.filename}</p>
      {error && <div className="alert error" role="alert">{error}</div>}
      <form className="fields" onSubmit={submit}>
        <label className="field">Jenis file
          <select value={value.category_id} onChange={(e) => set({ category_id: Number(e.target.value) })}>
            {categories.filter((c) => c.is_active || c.id === doc.category_id).map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
          </select>
        </label>
        <div className="pair">
          <label className="field">Bulan
            <select value={value.month} onChange={(e) => set({ month: Number(e.target.value) })}>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </label>
          <label className="field">Tahun
            <input type="number" min={2000} max={2099} required value={value.year} onChange={(e) => set({ year: Number(e.target.value) })} />
          </label>
        </div>
        <NokolAutocomplete label="NOKOL" value={value.nokol} onChange={(nokol) => set({ nokol })} />
        <label className="field">Keterangan (opsional)
          <input maxLength={60} value={value.label} onChange={(e) => set({ label: e.target.value })} />
        </label>
        <div className="foot">
          <button type="button" onClick={onClose}>Batal</button>
          <button className="primary" disabled={busy || !value.nokol.trim()}>{busy ? "Menyimpan…" : "Simpan"}</button>
        </div>
      </form>
    </dialog>
  );
}
