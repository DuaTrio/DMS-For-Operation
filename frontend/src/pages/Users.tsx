import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import ActionMenu from "../components/ActionMenu";
import Dialog from "../components/ConfirmDialog";
import Icon from "../components/Icon";
import { Clip, Empty, Status, TableState } from "../components/ui";
import { initials } from "../lib/format";
import Messages from "../lib/Messages";
import Pager from "../lib/Pager";
import { menusFor, PAGES, ROLES } from "../lib/pages";
import { useAction } from "../lib/useAction";
import type { Role, User } from "../types";
import UserForm from "./UserForm";

const SIZE = 10;
const NO_FILTER = { q: "", tab: "all" };
const TABS: [string, string, (u: User) => boolean][] = [
  ["all", "Semua", () => true], ...(Object.keys(ROLES) as Role[]).map((r): [string, string, (u: User) => boolean] => [r, ROLES[r].label, (u) => u.role === r]),
  ["inactive", "Nonaktif", (u) => !u.is_active],
];
const RoleTag = ({ role }: { role: Role }) => <span className={`tag${role === "admin" ? " t" : role === "operator" ? " o" : ""}`}>{ROLES[role].label}</span>;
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
      return (
        <section className="panel">{users ? <Empty icon="users" title="Akun ini sudah tidak ada" action={<a className="btn" href="#/users">Kembali ke daftar</a>} />
          : error ? <Empty icon="alert" title="Data gagal dimuat" action={<button className="btn" onClick={() => run(load)}>Coba lagi</button>} />
            : <div className="pad" role="status">Memuat…</div>}</section>
      );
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
  const inTab = TABS.find(([key]) => key === filter.tab)![2];
  const found = all.filter((u) => inTab(u) && (!term || `${u.username} ${u.full_name}`.toLowerCase().includes(term)));
  const current = Math.min(page, Math.max(1, Math.ceil(found.length / SIZE)));
  const own = (u: User) => u.id === me.id && "Tidak bisa untuk akun sendiri";
  const patch = (u: User, is_active: boolean, message: string) =>
    change(() => api(`/users/${u.id}`, { method: "PATCH", json: { is_active } }), message);

  return (
    <>
      <Messages error={users ? error : ""} notice={notice || saved} />
      <div className="split">
        <section className="panel">
          <div className="tools">
            <div className="search"><Icon name="search" />
              <input className="in" type="search" aria-label="Cari NPP atau nama" placeholder="Cari NPP atau nama lengkap"
                value={filter.q} onChange={(e) => { setFilter({ ...filter, q: e.target.value }); setPage(1); }} />
            </div>
            <div className="tabs" role="group" aria-label="Saring role dan status">
              {TABS.map(([key, title, test]) => (
                <button type="button" className="tab" key={key} aria-pressed={filter.tab === key} onClick={() => { setFilter({ ...filter, tab: key }); setPage(1); }}>
                  {title} <b>{all.filter(test).length}</b></button>
              ))}
            </div>
          </div>
          <table className="people">
            <thead><tr><th>Pengguna</th><th className="w-role">Role</th><th className="act">Aksi</th></tr></thead>
            <tbody>
              {!users && <TableState cols={3} failed={!!error} onRetry={() => run(load)} />}
              {found.slice((current - 1) * SIZE, current * SIZE).map((u) => (
                <tr key={u.id} className={`row${u.is_active ? "" : " off"}`}>
                  <td><div className="filecell"><span className="ini">{initials(u.full_name)}</span><div>
                    <div className="named"><b className="clip" title={u.full_name}>{u.full_name}</b>{!u.is_active && <span className="tag">Nonaktif</span>}</div>
                    <span className="small muted"><Clip text={/^\d+$/.test(u.username) ? `NPP ${u.username}` : `Username ${u.username}`} /></span>
                  </div></div></td>
                  <td className="w-role"><RoleTag role={u.role} /></td>
                  <td className="act">
                    <ActionMenu label={`Aksi untuk ${u.full_name}`} actions={[
                      { label: "Lihat detail", icon: "eye", run: () => setModal({ kind: "detail", user: u }) },
                      { label: "Edit pengguna", icon: "edit", run: () => { location.hash = `#/users/${u.id}/edit`; } },
                      { label: "Ubah role", icon: "role", disabled: own(u), run: () => { location.hash = `#/users/${u.id}/role`; } },
                      {
                        label: u.is_active ? "Nonaktifkan" : "Aktifkan", icon: u.is_active ? "minus" : "ok", danger: u.is_active, disabled: own(u),
                        run: () => (u.is_active ? setModal({ kind: "deactivate", user: u }) : patch(u, true, `${u.full_name} diaktifkan`)),
                      },
                      { label: "Hapus pengguna", icon: "trash", danger: true, disabled: own(u), run: () => setModal({ kind: "delete", user: u }) },
                    ]} />
                  </td>
                </tr>
              ))}
              {users && !found.length && <tr><td colSpan={3}><Empty icon="search" title="Tidak ada pengguna yang cocok"
                action={<button className="btn" onClick={() => setFilter(NO_FILTER)}>Reset filter</button>} /></td></tr>}
            </tbody>
          </table>
          {users && <Pager page={current} size={SIZE} total={found.length} unit="pengguna" onPage={setPage} />}
        </section>
        <section className="panel">
          <div className="pad"><h2>Akses tiap role</h2></div>
          <table className="matrix">
            <thead><tr><th>Menu</th><th>Admin</th><th>Operator</th><th>Viewer</th></tr></thead>
            <tbody>{PAGES.map((p) => (
              <tr key={p.path}><td>{p.label}</td>{(["admin", "operator", "viewer"] as Role[]).map((r) => (
                p.roles.includes(r) ? <td key={r}><Icon name="check" /><span className="sr">Bisa</span></td> : <td key={r} className="no">–<span className="sr">Tidak</span></td>
              ))}</tr>
            ))}</tbody>
          </table>
        </section>
      </div>

      {modal?.kind === "detail" && (
        <Dialog title={modal.user.full_name} onClose={() => setModal(null)}>
          <dl className="kv">
            <dt>NPP</dt><dd>{modal.user.username}</dd>
            <dt>Role</dt><dd><RoleTag role={modal.user.role} /></dd>
            <dt>Menu</dt><dd>{menusFor(modal.user.role).join(", ")}</dd>
            <dt>Status</dt><dd>{modal.user.is_active ? <Status tone="ok" icon="ok">Aktif</Status> : <Status tone="idle" icon="minus">Nonaktif</Status>}</dd>
          </dl>
        </Dialog>
      )}
      {modal?.kind === "deactivate" && (
        <Dialog title={`Nonaktifkan ${modal.user.full_name}?`} confirmLabel="Nonaktifkan" onClose={() => setModal(null)}
          onConfirm={() => patch(modal.user, false, `${modal.user.full_name} dinonaktifkan`)}>
          <p>Pengguna ini langsung keluar dari aplikasi dan tidak bisa login sampai diaktifkan lagi.</p>
        </Dialog>
      )}
      {modal?.kind === "delete" && (
        <Dialog title={`Hapus ${modal.user.full_name}?`} confirmLabel="Hapus" delay={5} onClose={() => setModal(null)}
          onConfirm={() => change(() => api(`/users/${modal.user.id}`, { method: "DELETE" }), `${modal.user.full_name} dihapus`)}>
          <p>{modal.user.has_history
            ? "Akun hilang dari daftar dan tidak bisa login lagi. Namanya tetap tercatat pada dokumen dan audit log."
            : "Akun ini belum pernah dipakai, jadi akan dihapus total."} Tindakan ini tidak bisa dibatalkan.</p>
        </Dialog>
      )}
    </>
  );
}
