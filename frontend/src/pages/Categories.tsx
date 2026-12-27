import { FormEvent, useEffect, useState } from "react";
import { api } from "../api";
import Messages from "../lib/Messages";
import { useAction } from "../lib/useAction";
import type { Category, User } from "../types";

const splitKeywords = (text: string) => text.split(",").map((k) => k.trim()).filter(Boolean);

export default function Categories({ user }: { user: User }) {
  const admin = user.role === "admin";
  const [rows, setRows] = useState<Category[]>([]);
  const [form, setForm] = useState({ code: "", name: "", keywords: "" });
  const [edit, setEdit] = useState<{ id: number; name: string; keywords: string } | null>(null);
  const { error, notice, busy, run } = useAction();

  const load = async () => setRows(await api<Category[]>("/categories"));
  useEffect(() => { run(load); }, []);

  function create(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      await api("/categories", { json: { code: form.code, name: form.name, keywords: splitKeywords(form.keywords) } });
      setForm({ code: "", name: "", keywords: "" });
      await load();
      return "Kategori ditambahkan.";
    });
  }

  const patch = (id: number, json: object, message: string) => run(async () => {
    await api(`/categories/${id}`, { method: "PATCH", json });
    setEdit(null);
    await load();
    return message;
  });

  return (
    <>
      <Messages error={error} notice={notice} />
      {admin && (
        <form className="card row" onSubmit={create}>
          <label className="field">Kode<input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required /></label>
          <label className="field">Nama<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label className="field">Kata kunci (pisahkan dengan koma)<input value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} /></label>
          <button className="primary" disabled={busy} style={{ alignSelf: "end" }}>Tambah kategori</button>
        </form>
      )}
      <div className="card wrap">
        <table>
          <thead><tr><th>Kode</th><th>Nama</th><th>Kata kunci</th><th>Status</th>{admin && <th>Aksi</th>}</tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td>{c.code}</td>
                <td>{edit?.id === c.id ? <input aria-label="Nama" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /> : c.name}</td>
                <td>{edit?.id === c.id ? <input aria-label="Kata kunci" value={edit.keywords} onChange={(e) => setEdit({ ...edit, keywords: e.target.value })} /> : c.keywords.join(", ") || "—"}</td>
                <td><span className={`badge ${c.is_active ? "ok" : "idle"}`}>{c.is_active ? "Aktif" : "Nonaktif"}</span></td>
                {admin && (
                  <td>
                    <div className="row">
                      {edit?.id === c.id ? (
                        <>
                          <button disabled={busy} onClick={() => patch(c.id, { name: edit.name, keywords: splitKeywords(edit.keywords) }, "Kategori disimpan.")}>Simpan</button>
                          <button onClick={() => setEdit(null)}>Batal</button>
                        </>
                      ) : (
                        <button onClick={() => setEdit({ id: c.id, name: c.name, keywords: c.keywords.join(", ") })}>Ubah</button>
                      )}
                      <button disabled={busy} onClick={() => (!c.is_active || confirm(`Nonaktifkan kategori ${c.code}? File baru tidak bisa memakai kategori ini.`))
                        && patch(c.id, { is_active: !c.is_active }, c.is_active ? "Kategori dinonaktifkan." : "Kategori diaktifkan.")}>
                        {c.is_active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5}>{admin ? "Belum ada kategori. Tambahkan di atas." : "Belum ada kategori yang diizinkan untuk Anda. Hubungi administrator."}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
