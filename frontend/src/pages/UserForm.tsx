import { FormEvent, useState } from "react";
import { api, ApiError, errorText } from "../api";
import Icon from "../components/Icon";
import PasswordField from "../components/PasswordField";
import { Note } from "../components/ui";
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
  const [errors, setErrors] = useState({ npp: "", name: "", password: "" });
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problems = {
      npp: !user && !/^[0-9]{3,64}$/.test(npp) ? "Isi NPP, angka saja, minimal 3 digit." : "",
      name: name.trim() ? "" : "Nama lengkap wajib diisi.",
      password: (!user || password) && !RULES.every(([, ok]) => ok(password)) ? "Password belum memenuhi semua ketentuan." : "",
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
      onSaved(user ? `Perubahan ${name.trim()} disimpan` : `Pengguna ${name.trim()} dibuat`);
    } catch (e) {
      // NPP ganda (409) ditampilkan tepat di kolom NPP; isian lain tetap ada di form.
      if (!user && e instanceof ApiError && e.status === 409) setErrors({ ...problems, npp: `${e.message}.` });
      else setFailure(errorText(e));
      setBusy(false);
    }
  }

  return (
    <form className="panel sheet" onSubmit={submit} noValidate>
      <section className="sect" aria-labelledby="section-account">
        <h2 id="section-account">Akun</h2>
        <div className="form">
          <div className="two">
            <label className="field"><span>NPP</span>
              <input className="in" value={npp} disabled={!!user} inputMode="numeric" maxLength={64} autoComplete="off" autoFocus={!user}
                aria-invalid={!!errors.npp} onChange={(e) => { setNpp(e.target.value.replace(/[^0-9]/g, "")); setErrors((old) => ({ ...old, npp: "" })); }} />
              {errors.npp ? <span className="err">{errors.npp}</span> : <span className="hint">{user ? "Tidak bisa diubah" : "Dipakai untuk login. Angka saja, minimal 3 digit."}</span>}
            </label>
            <label className="field"><span>Nama lengkap</span>
              <input className="in" value={name} maxLength={128} autoComplete="off" autoFocus={!!user && !focusRole} aria-invalid={!!errors.name} onChange={(e) => setName(e.target.value)} />
              {errors.name && <span className="err">{errors.name}</span>}
            </label>
          </div>
          <div>
            <PasswordField label={user ? <>Password baru <span className="opt">kosongkan bila tidak diganti</span></> : "Password"}
              value={password} onChange={setPassword} autoComplete="new-password" invalid={!!errors.password} />
            <ul className="rules">{RULES.map(([text, ok]) => {
              const met = ok(password);
              return <li key={text} className={met ? "ok" : undefined}><Icon name={met ? "ok" : "minus"} />{text}<span className="sr">{met ? " terpenuhi" : " belum terpenuhi"}</span></li>;
            })}</ul>
            {errors.password && <span className="err">{errors.password}</span>}
          </div>
          {self && password && <Note tone="warn" icon="alert">Setelah mengganti password sendiri, Anda akan diminta login lagi.</Note>}
        </div>
      </section>
      <section className="sect" aria-labelledby="section-role">
        <div><h2 id="section-role">Role</h2>{self && <p className="muted">Role akun sendiri tidak bisa diubah.</p>}</div>
        <div className="roles">
          {(Object.keys(ROLES) as Role[]).map((key) => (
            <label key={key}>
              <input type="radio" name="role" value={key} checked={role === key} disabled={self}
                autoFocus={focusRole && role === key} onChange={() => setRole(key)} />
              <span><b>{ROLES[key].label}</b><span className="muted">{menusFor(key).join(", ")}</span></span>
            </label>
          ))}
        </div>
      </section>
      {failure && <div className="failure"><Note tone="bad" icon="stop">{failure}</Note></div>}
      <div className="formfoot">
        <a className="btn" href="#/users">Batal</a>
        <button className={`btn primary${busy ? " loading" : ""}`} disabled={busy}>
          {busy ? "Menyimpan…" : user ? "Simpan Perubahan" : "Buat Pengguna"}
        </button>
      </div>
    </form>
  );
}
