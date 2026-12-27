import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import ActionMenu from "../components/ActionMenu";
import Dialog from "../components/ConfirmDialog";
import Messages from "../lib/Messages";
import Pager from "../lib/Pager";
import { menusFor, ROLES } from "../lib/pages";
import { useAction } from "../lib/useAction";
import type { Role, User } from "../types";
import UserForm from "./UserForm";

const SIZE = 10;
const NO_FILTER = { q: "", role: "", status: "" };
type Modal = { kind: "detail" | "deactivate" | "delete"; user: User } | null;

/** `sub` adalah bagian alamat setelah "users/": "", "new", "{id}/edit", atau "{id}/role". */
export default function Users({ me, sub }: { me: User; sub: string }) {
  const [users, setUsers] = useState<User[] | null>(null);
  const [filter, setFilter] = useState(NO_FILTER);
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<Modal>(null);
  const [saved, setSaved] = useState("");
  const { error, notice, run } = useAction();

  const load = useCallback(async () => setUsers(await api<User[]>("/users")), []);
  useEffect(() => { run(load); }, [load]);
  useEffect(() => { if (sub) setSaved(""); }, [sub]);

  const change = (action: () => Promise<unknown>, message: string) => {
    setSaved("");
    run(async () => {
      try { await action(); } finally { await load(); }
      return message;
    });
  };

  if (sub) {
    const [id, mode] = sub.split("/");
    const user = users?.find((u) => String(u.id) === id);
    if (sub !== "new" && !user) {
      return <><Messages error={error} notice="" /><p>{users ? "Pengguna tidak ditemukan." : "Memuat…"} <a href="#/users">Kembali</a></p></>;
    }
    return <UserForm key={sub} user={user} self={user?.id === me.id} focusRole={mode === "role"} onSaved={async (message) => {
      await load().catch(() => undefined);
      setFilter(NO_FILTER);
      setPage(1);
      location.hash = "#/users";
      setSaved(message);
    }} />;
  }

  const all = users ?? [];
  const term = filter.q.trim().toLowerCase();
  const found = all.filter((u) => (!term || `${u.username} ${u.full_name}`.toLowerCase().includes(term))
    && (!filter.role || u.role === filter.role)
    && (!filter.status || u.is_active === (filter.status === "active")));
  const current = Math.min(page, Math.max(1, Math.ceil(found.length / SIZE)));
  const pick = (key: keyof typeof NO_FILTER, value: string) => { setFilter({ ...filter, [key]: value }); setPage(1); };
  const count = (role: Role) => all.filter((u) => u.role === role).length;
  const access = (u: User) => (u.role === "admin" ? "Semua menu" : menusFor(u.role).join(", "));
  const patch = (u: User, is_active: boolean, message: string) =>
    change(() => api(`/users/${u.id}`, { method: "PATCH", json: { is_active } }), message);

  return (
    <>
      <div className="pagehead">
        <div><h2>Manajemen Pengguna</h2><p>Kelola akun, role, dan hak akses pengguna MODA.</p></div>
        <a className="btn primary" href="#/users/new">+ Tambah Pengguna</a>
      </div>
      <Messages error={error} notice={notice || saved} />
      <div className="card stats">
        {[["Total pengguna", all.length], ["Administrator", count("admin")], ["Operator", count("operator")],
          ["Viewer", count("viewer")], ["Nonaktif", all.filter((u) => !u.is_active).length]].map(([title, value]) => (
          <div key={title}><span className="mute">{title}</span><b>{value}</b></div>
        ))}
      </div>
      <div className="card">
        <div className="row" role="search">
          <input type="search" className="grow" aria-label="Cari NPP atau nama" placeholder="Cari NPP atau nama lengkap"
            value={filter.q} onChange={(e) => pick("q", e.target.value)} />
          <select aria-label="Filter role" value={filter.role} onChange={(e) => pick("role", e.target.value)}>
            <option value="">Semua role</option>
            {(Object.keys(ROLES) as Role[]).map((r) => <option key={r} value={r}>{ROLES[r].label}</option>)}
          </select>
          <select aria-label="Filter status" value={filter.status} onChange={(e) => pick("status", e.target.value)}>
            <option value="">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option>
          </select>
          <button type="button" onClick={() => { setFilter(NO_FILTER); setPage(1); }}>Reset</button>
        </div>
        <div className="wrap">
          <table className="users">
            <thead><tr><th>Pengguna</th><th>Role</th><th className="act">Aksi</th></tr></thead>
            <tbody>
              {found.slice((current - 1) * SIZE, current * SIZE).map((u) => (
                <tr key={u.id}>
                  <td><b>{u.full_name}</b><div className="mute">{u.username}</div></td>
                  <td><span className={`badge role-${u.role}`}>{ROLES[u.role].label}</span></td>
                  <td className="act">
                    <ActionMenu label={`Aksi untuk ${u.full_name}`} actions={[
                      { label: "Lihat detail", run: () => setModal({ kind: "detail", user: u }) },
                      { label: "Edit pengguna", run: () => { location.hash = `#/users/${u.id}/edit`; } },
                      { label: "Ubah role", disabled: u.id === me.id, run: () => { location.hash = `#/users/${u.id}/role`; } },
                      {
                        label: u.is_active ? "Nonaktifkan pengguna" : "Aktifkan pengguna", danger: u.is_active, disabled: u.id === me.id,
                        run: () => (u.is_active ? setModal({ kind: "deactivate", user: u }) : patch(u, true, `${u.full_name} diaktifkan.`)),
                      },
                      { label: "Hapus pengguna", danger: true, disabled: u.id === me.id, run: () => setModal({ kind: "delete", user: u }) },
                    ]} />
                  </td>
                </tr>
              ))}
              {users && !found.length && <tr><td colSpan={3}>Tidak ada pengguna yang cocok. Ubah atau reset filter.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="mute">{found.length} pengguna</p>
        <Pager page={current} size={SIZE} total={found.length} onPage={setPage} />
      </div>

      {modal?.kind === "detail" && (
        <Dialog title={modal.user.full_name} onClose={() => setModal(null)}>
          <dl>
            <dt>NPP</dt><dd>{modal.user.username}</dd>
            <dt>Role</dt><dd>{ROLES[modal.user.role].label}</dd>
            <dt>Hak akses</dt><dd>{access(modal.user)}</dd>
            <dt>Status</dt><dd>{modal.user.is_active ? "Aktif" : "Nonaktif"}</dd>
          </dl>
        </Dialog>
      )}
      {modal?.kind === "deactivate" && (
        <Dialog title={`Nonaktifkan ${modal.user.full_name}?`} confirmLabel="Nonaktifkan" onClose={() => setModal(null)}
          onConfirm={() => patch(modal.user, false, `${modal.user.full_name} dinonaktifkan.`)}>
          <p>Pengguna ini langsung keluar dari aplikasi dan tidak bisa login sampai diaktifkan lagi.</p>
        </Dialog>
      )}
      {modal?.kind === "delete" && (
        <Dialog title={`Hapus ${modal.user.full_name}?`} confirmLabel="Hapus" delay={5} onClose={() => setModal(null)}
          onConfirm={() => change(() => api(`/users/${modal.user.id}`, { method: "DELETE" }), `${modal.user.full_name} dihapus.`)}>
          <p>{modal.user.has_history
            ? "Akun hilang dari daftar dan tidak bisa login lagi. Namanya tetap tercatat pada dokumen dan audit log."
            : "Akun ini belum pernah dipakai, jadi akan dihapus total."} Tindakan ini tidak bisa dibatalkan.</p>
        </Dialog>
      )}
    </>
  );
}
