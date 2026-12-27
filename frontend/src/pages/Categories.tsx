import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import ActionMenu from "../components/ActionMenu";
import Dialog from "../components/ConfirmDialog";
import { Clip, Empty, Status, TableState } from "../components/ui";
import Messages from "../lib/Messages";
import { useAction } from "../lib/useAction";
import type { Category } from "../types";

const BLANK = { code: "", name: "", keywords: "" };
const splitKeywords = (text: string) => text.split(",").map((k) => k.trim()).filter(Boolean);

export default function Categories() {
  const [rows, setRows] = useState<Category[] | null>(null);
  const [form, setForm] = useState(BLANK);
  const [edit, setEdit] = useState<Category | null>(null);
  const [closing, setClosing] = useState<Category | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const { error, notice, busy, run } = useAction();

  const load = useCallback(async () => setRows(await api<Category[]>("/categories")), []);
  useEffect(() => { run(load); }, [load]);

  const open = (category: Category | null) => {
    setEdit(category);
    setForm(category ? { code: category.code, name: category.name, keywords: category.keywords.join(", ") } : BLANK);
    if (category) setTimeout(() => nameInput.current?.focus()); // setelah menu tindakan mengembalikan fokusnya
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      const json = { name: form.name, keywords: splitKeywords(form.keywords) };
      if (edit) await api(`/categories/${edit.id}`, { method: "PATCH", json });
      else await api("/categories", { json: { code: form.code, ...json } });
      await load();
      open(null);
      return edit ? `Kategori ${edit.code} disimpan` : "Kategori ditambahkan";
    });
  }

  const activate = (c: Category, is_active: boolean) => run(async () => {
    await api(`/categories/${c.id}`, { method: "PATCH", json: { is_active } });
    await load();
    return `Kategori ${c.code} ${is_active ? "diaktifkan" : "dinonaktifkan"}`;
  });

  return (
    <>
      <Messages error={error} notice={notice} />
      <div className="split">
        <section className="panel">
          <table className="cats">
            <thead><tr><th>Kode</th><th className="p2">Nama</th><th className="p2">Kata kunci</th><th>Status</th><th className="act"><span className="sr">Aksi</span></th></tr></thead>
            <tbody>
              {!rows && <TableState cols={5} failed={!!error} onRetry={() => run(load)} />}
              {rows?.map((c) => (
                <tr key={c.id} className={`row${edit?.id === c.id ? " open" : ""}`}>
                  <td><b className="clip" title={c.code}>{c.code}</b></td>
                  <td className="p2"><span className="clip" title={c.name}>{c.name}</span></td>
                  <td className="p2">{c.keywords.length ? <Clip text={c.keywords.join(", ")} /> : <span className="muted">–</span>}</td>
                  <td>{c.is_active ? <Status tone="ok" icon="ok">Aktif</Status> : <Status tone="idle" icon="minus">Nonaktif</Status>}</td>
                  <td className="act"><ActionMenu label={`Aksi untuk ${c.code}`} actions={[
                    { label: "Ubah", icon: "edit", run: () => open(c) },
                    c.is_active ? { label: "Nonaktifkan", icon: "minus", danger: true, run: () => setClosing(c) }
                      : { label: "Aktifkan", icon: "ok", run: () => { activate(c, true); } },
                  ]} /></td>
                </tr>
              ))}
              {rows && !rows.length && <tr><td colSpan={5}><Empty icon="folder" title="Belum ada kategori" /></td></tr>}
            </tbody>
          </table>
        </section>
        <form className="panel form pad" onSubmit={submit}>
          <h2>{edit ? `Ubah ${edit.code}` : "Tambah kategori"}</h2>
          {!edit && (
            <label className="field"><span>Kode</span>
              <input className="in" value={form.code} placeholder="mis. SETORAN" onChange={(e) => setForm({ ...form, code: e.target.value })} required />
              <span className="hint">Menjadi awal nama file dan nama folder. Tidak bisa diubah.</span>
            </label>
          )}
          <label className="field"><span>Nama</span>
            <input className="in" ref={nameInput} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </label>
          <label className="field"><span>Kata kunci <span className="opt">opsional, pisahkan dengan koma</span></span>
            <input className="in" value={form.keywords} placeholder="mis. iuran, setor" onChange={(e) => setForm({ ...form, keywords: e.target.value })} />
          </label>
          <div className="btns">
            {edit && <button type="button" className="btn" onClick={() => open(null)}>Batal</button>}
            <button className="btn primary grow" disabled={busy}>{edit ? "Simpan" : "Tambah kategori"}</button>
          </div>
        </form>
      </div>
      {closing && (
        <Dialog title={`Nonaktifkan ${closing.code}?`} confirmLabel="Nonaktifkan" onClose={() => setClosing(null)} onConfirm={() => activate(closing, false)}>
          <p>File baru tidak bisa memakai kategori ini. Dokumen yang sudah tersimpan tidak berubah.</p>
        </Dialog>
      )}
    </>
  );
}
