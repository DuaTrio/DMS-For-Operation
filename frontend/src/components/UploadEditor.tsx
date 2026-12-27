import { useEffect, useRef, useState } from "react";
import type { Category, Item } from "../types";
import NameFields, { NameValue, toParts } from "./NameFields";
import { FolderPath, missingParts, NameLabel, useCompany } from "./NameParts";
import { Note } from "./ui";

/** Form di bawah baris file: mengisi bagian nama yang belum terbaca. */
export default function UploadEditor({ item, categories, busy, error, hasNext, findWithoutNokol, onClose, onSave }: {
  item: Item; categories: Category[]; busy: boolean; error: string; hasNext: boolean;
  findWithoutNokol: (except: string) => Promise<string[]>; onClose: () => void; onSave: (value: NameValue, alsoIds: string[]) => void;
}) {
  const now = new Date();
  const [value, setValue] = useState<NameValue>({
    category_id: String(item.category_id ?? ""), month: String(item.month ?? now.getMonth() + 1), year: String(item.year ?? now.getFullYear()),
    nokol: item.nokol ?? "", label: item.label ?? "",
  });
  const [others, setOthers] = useState<string[]>([]);
  const [share, setShare] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const company = useCompany(value.nokol) || (value.nokol.trim() === item.nokol ? item.company ?? "" : "");
  const parts = toParts(value, categories, company);

  useEffect(() => {
    const first = !item.category_id ? "Jenis" : !item.company ? "NOKOL" : "Jenis";
    form.current?.scrollIntoView({ block: "nearest" });
    form.current?.querySelector<HTMLElement>(`[data-part="${first}"]`)?.focus({ preventScroll: true });
    findWithoutNokol(item.id).then(setOthers).catch(() => undefined);
  }, [item.id]);

  return (
    <form className="editor" ref={form} onSubmit={(e) => { e.preventDefault(); onSave(value, share ? others : []); }}
      onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) onClose(); }}>
      <div className="grid5"><NameFields value={value} onChange={setValue} categories={categories} /></div>
      <div className="result"><NameLabel parts={parts} /><FolderPath parts={parts} /></div>
      {error && <Note tone="bad" icon="stop">{error}</Note>}
      <div className="end">
        <label>{others.length > 0 && <><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /><span>Pakai NOKOL ini juga untuk {others.length} file lain yang NOKOL-nya kosong</span></>}</label>
        <button type="button" className="btn" onClick={onClose}>Tutup</button>
        <button className="btn primary" disabled={busy || missingParts(parts).length > 0}>{hasNext ? "Simpan, lanjut berikutnya" : "Simpan"}</button>
      </div>
    </form>
  );
}
