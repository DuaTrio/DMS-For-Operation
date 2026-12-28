import { FormEvent, useEffect, useRef, useState } from "react";
import { api, errorText } from "../api";
import type { Company, Nokol, Paged } from "../types";
import { Note } from "./ui";

export default function RenameCompanyDialog({ row, onClose, onSaved }: {
  row: Nokol; onClose: () => void; onSaved: (name: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(row.company_name);
  const [affected, setAffected] = useState<string[]>([row.nokol]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  useEffect(() => {
    api<Paged<Company>>(`/master/companies?q=${encodeURIComponent(row.company_name)}&size=200`)
      .then((r) => setAffected(r.items.find((c) => c.id === row.company_id)?.nokol ?? [row.nokol]))
      .catch(() => undefined);
  }, [row]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<{ name: string }>(`/master/companies/${row.company_id}`, { method: "PATCH", json: { name } });
      onSaved(result.name);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} onClose={onClose} aria-label="Ganti nama perusahaan">
      <form onSubmit={submit}>
        <div className="dh"><h2>Ganti nama perusahaan</h2></div>
        <div className="db">
          {error && <Note tone="bad" icon="stop">{error}</Note>}
          <label className="field"><span>Nama perusahaan</span>
            <input className="in" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={200} autoFocus />
          </label>
          <Note tone="warn" icon="alert">
            Berlaku untuk {affected.length} NOKOL: {affected.slice(0, 10).join(", ")}{affected.length > 10 ? ", dan lainnya" : ""}.
            Nama file yang sudah tersimpan tetap memakai nama lama.
          </Note>
        </div>
        <div className="df">
          <button type="button" className="btn" onClick={onClose}>Batal</button>
          <button className={`btn primary${busy ? " loading" : ""}`} disabled={busy || name.trim() === row.company_name}>{busy ? "Menyimpan…" : "Simpan"}</button>
        </div>
      </form>
    </dialog>
  );
}
