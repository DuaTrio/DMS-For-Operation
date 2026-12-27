import { FormEvent, useState } from "react";
import { api, errorText } from "../api";
import { menusFor, ROLES } from "../lib/pages";
import type { Role, User } from "../types";

const RULES: [string, (p: string) => boolean][] = [
  ["Minimal 8 karakter", (p) => p.length >= 8],
  ["Huruf kapital", (p) => /\p{Lu}/u.test(p)],
  ["Huruf kecil", (p) => /\p{Ll}/u.test(p)],
  ["Angka", (p) => /\p{Nd}/u.test(p)],
  ["Simbol", (p) => /[^\p{L}\p{N}\s]/u.test(p)],
];

/** Form tambah (tanpa `user`) dan ubah pengguna. */
export default function UserForm({ user, self, focusRole, onSaved }: {
  user?: User; self: boolean; focusRole?: boolean; onSaved: (message: string) => void;
}) {
  const [npp, setNpp] = useState(user?.username ?? "");
  const [name, setName] = useState(user?.full_name ?? "");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>(user?.role ?? "operator");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({ npp: "", name: "", password: "" });
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problems = {
      npp: !user && !/^[0-9]{3,64}$/.test(npp) ? "Isi NPP, angka saja, minimal 3 digit." : "",
      name: name.trim() ? "" : "Nama lengkap wajib diisi.",
      password: (!user || password) && !RULES.every(([, ok]) => ok(password)) ? "Password belum memenuhi semua ketentuan di bawah." : "",
    };
    setErrors(problems);
    setFailure("");
    if (problems.npp || problems.name || problems.password) return;
    setBusy(true);
    try {
      if (user) {
        await api(`/users/${user.id}`, {
          method: "PATCH",
          json: { full_name: name, ...(!self && { role }), ...(password && { password }) },
        });
      } else {
        await api("/users", { json: { username: npp, full_name: name, password, role } });
      }
      onSaved(user ? `Perubahan ${name.trim()} disimpan.` : `Pengguna ${name.trim()} dibuat.`);
    } catch (e) {
      setFailure(errorText(e)); // isian tetap ada di form
      setBusy(false);
    }
  }

  return (
    <>
      <a className="back" href="#/users">← Kembali ke Manajemen Pengguna</a>
      <div className="pagehead">
        <div>
          <h2>{user ? "Edit Pengguna" : "Tambah Pengguna"}</h2>
          <p>{user ? `Ubah data dan role ${user.full_name}.` : "Buat akun baru dan tentukan role pengguna."}</p>
        </div>
      </div>
      <form className="card sheet" onSubmit={submit} noValidate>
        <fieldset aria-labelledby="section-account">
          <div><h3 id="section-account">1. Informasi akun</h3><p className="mute">Dipakai untuk login.</p></div>
          <div className="fields">
            <label className="field">NPP
              <input value={npp} disabled={!!user} inputMode="numeric" maxLength={64} autoComplete="off" autoFocus={!user}
                aria-invalid={!!errors.npp} onChange={(e) => setNpp(e.target.value.replace(/[^0-9]/g, ""))} />
              <span className="mute">{user ? "NPP tidak bisa diubah." : "Angka saja. Dipakai sebagai nama login."}</span>
              {errors.npp && <span className="err">{errors.npp}</span>}
            </label>
            <label className="field">Nama lengkap
              <input value={name} maxLength={128} autoComplete="off" aria-invalid={!!errors.name} onChange={(e) => setName(e.target.value)} />
              {errors.name && <span className="err">{errors.name}</span>}
            </label>
            <label className="field">{user ? "Password baru (kosongkan bila tidak diganti)" : "Password"}
              <span className="pw">
                <input type={show ? "text" : "password"} value={password} autoComplete="new-password" maxLength={256}
                  aria-invalid={!!errors.password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" aria-pressed={show} onClick={() => setShow(!show)}>{show ? "Sembunyikan" : "Tampilkan"}</button>
              </span>
              {errors.password && <span className="err">{errors.password}</span>}
            </label>
            <ul className="rules">{RULES.map(([text, ok]) => <li key={text} className={ok(password) ? "ok" : undefined}>{text}</li>)}</ul>
            {self && password && <p className="mute">Setelah mengganti password sendiri, Anda akan diminta login lagi.</p>}
          </div>
        </fieldset>
        <fieldset aria-labelledby="section-role">
          <div>
            <h3 id="section-role">2. Role</h3>
            <p className="mute">{self ? "Role akun sendiri tidak bisa diubah." : "Menentukan menu yang bisa dipakai."}</p>
          </div>
          <div className="choices">
            {(Object.keys(ROLES) as Role[]).map((key) => (
              <label key={key}>
                <input type="radio" name="role" value={key} checked={role === key} disabled={self}
                  autoFocus={focusRole && role === key} onChange={() => setRole(key)} />
                <span>
                  <b>{ROLES[key].label}</b><span className="mute">{ROLES[key].description}</span>
                  <span className="menus">{menusFor(key).map((m) => <i key={m}>{m}</i>)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {failure && <div className="alert error" role="alert">{failure}</div>}
        <div className="foot">
          <a className="btn" href="#/users">Batal</a>
          <button className={`primary${busy ? " loading" : ""}`} disabled={busy}>
            {busy ? "Menyimpan…" : user ? "Simpan Perubahan" : "Buat Pengguna"}
          </button>
        </div>
      </form>
    </>
  );
}
