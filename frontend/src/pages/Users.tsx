import { FormEvent, useEffect, useState } from "react";
import { api } from "../api";
import Messages from "../lib/Messages";
import { useAction } from "../lib/useAction";
import type { Category, Role, User } from "../types";

const EMPTY = { username: "", full_name: "", password: "", role: "operator" as Role };

export default function Users({ me }: { me: User }) {
  const [users, setUsers] = useState<User[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState(EMPTY);
  const { error, notice, busy, run } = useAction();

  const load = async () => {
    const [u, c] = await Promise.all([api<User[]>("/users"), api<Category[]>("/categories")]);
    setUsers(u);
    setCategories(c);
  };
  useEffect(() => { run(load); }, []);

  const change = (action: () => Promise<unknown>, message: string) => run(async () => {
    try { await action(); } finally { await load(); }
    return message;
  });

  function create(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      await api("/users", { json: form });
      setForm(EMPTY);
      await load();
      return "Pengguna ditambahkan.";
    });
  }

  function toggle(user: User, id: number) {
    const ids = user.category_ids ?? [];
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
    change(() => api(`/users/${user.id}/categories`, { method: "PUT", json: { category_ids: next } }), `Akses ${user.username} disimpan.`);
  }

  const update = (user: User, json: object) =>
    change(() => api(`/users/${user.id}`, { method: "PATCH", json }), `Pengguna ${user.username} disimpan.`);

  return (
    <>
      <Messages error={error} notice={notice} />
      <form className="card row" onSubmit={create}>
        <label className="field">Username<input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="off" required /></label>
        <label className="field">Nama lengkap<input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required /></label>
        <label className="field">Password (min. 8 karakter: huruf kapital, huruf kecil, angka, simbol)<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" minLength={8} required /></label>
        <label className="field">Role
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
            <option value="admin">Administrator</option><option value="operator">Operator</option><option value="viewer">Viewer</option>
          </select>
        </label>
        <button className="primary" disabled={busy} style={{ alignSelf: "end" }}>Tambah pengguna</button>
      </form>
      <div className="card wrap">
        <table>
          <thead><tr><th>Pengguna</th><th>Role</th><th>Kategori yang diizinkan</th><th>Status</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.full_name}<div className="mute">{u.username}</div></td>
                <td>
                  <select aria-label={`Role ${u.username}`} value={u.role} disabled={busy || u.id === me.id} onChange={(e) => {
                    const role = e.target.value;
                    if (confirm(`Ubah role ${u.username} menjadi ${role}? Hak aksesnya langsung berubah.`)) update(u, { role });
                  }}>
                    <option value="admin">Administrator</option><option value="operator">Operator</option><option value="viewer">Viewer</option>
                  </select>
                </td>
                <td>
                  {u.role === "admin" ? <span className="mute">Semua kategori</span> : (
                    <div className="row">
                      {categories.map((c) => (
                        <label key={c.id}><input type="checkbox" checked={u.category_ids?.includes(c.id) ?? false} disabled={busy} onChange={() => toggle(u, c.id)} /> {c.code}</label>
                      ))}
                    </div>
                  )}
                </td>
                <td>
                  <div className="row">
                    <span className={`badge ${u.is_active ? "ok" : "idle"}`}>{u.is_active ? "Aktif" : "Nonaktif"}</span>
                    {u.id !== me.id && <button disabled={busy} onClick={() => (!u.is_active || confirm(`Nonaktifkan ${u.username}? Pengguna ini tidak bisa login sampai diaktifkan lagi.`))
                      && update(u, { is_active: !u.is_active })}>{u.is_active ? "Nonaktifkan" : "Aktifkan"}</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
