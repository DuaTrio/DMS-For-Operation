import { FormEvent, useEffect, useRef, useState } from "react";
import { api, errorText } from "../api";
import type { Category, DocumentRow } from "../types";
import NameFields, { toParts } from "./NameFields";
import { FolderPath, missingParts, NameLabel, useCompany } from "./NameParts";
import { DocIcon, FileName, Note } from "./ui";

/** Nama file disusun server dari isian ini, sama seperti saat upload. */
export default function RenameDialog({ document: doc, categories, onClose, onSaved }: {
  document: DocumentRow; categories: Category[]; onClose: () => void; onSaved: (filename: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [initial] = useState({ category_id: String(doc.category_id), month: String(doc.month), year: String(doc.year), nokol: doc.nokol, label: doc.label });
  const [value, setValue] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const company = useCompany(value.nokol) || (value.nokol.trim() === doc.nokol ? doc.company : "");
  const choices = categories.filter((c) => c.is_active || c.id === doc.category_id);
  const parts = toParts(value, choices, company);
  const unchanged = (Object.keys(initial) as (keyof typeof initial)[]).every((k) => initial[k].trim() === value[k].trim());
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const json = { ...value, category_id: Number(value.category_id), month: Number(value.month), year: Number(value.year), nokol: value.nokol.trim() };
      const result = await api<{ filename: string }>(`/documents/${doc.id}`, { method: "PATCH", json });
      onSaved(result.filename);
    } catch (e) {
      setError(errorText(e)); // isian tetap ada di form
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="wide" onClose={onClose} aria-label="Ubah penamaan">
      <form onSubmit={submit}>
        <div className="dh"><h2>Ubah penamaan</h2></div>
        <div className="db">
          <div className="filecell"><DocIcon filename={doc.filename} /><div><FileName name={doc.filename} /></div></div>
          {error && <Note tone="bad" icon="stop">{error}</Note>}
          <div className="two"><NameFields value={value} onChange={setValue} categories={choices} /></div>
          <div className="result"><h3>Nama baru</h3><NameLabel parts={parts} /><FolderPath parts={parts} /></div>
        </div>
        <div className="df">
          <button type="button" className="btn" onClick={onClose}>Batal</button>
          <button className={`btn primary${busy ? " loading" : ""}`} disabled={busy || unchanged || missingParts(parts).length > 0}>{busy ? "Menyimpan…" : "Simpan"}</button>
        </div>
      </form>
    </dialog>
  );
}
