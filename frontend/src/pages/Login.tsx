import { FormEvent, useState } from "react";
import { api, errorText } from "../api";
import PasswordField from "../components/PasswordField";
import { Note } from "../components/ui";
import type { User } from "../types";

const DRAWERS = [
  ["Dokumen", "Nama file seragam, otomatis"],
  ["Informasi", "Cari lewat NOKOL, perusahaan, atau periode"],
  ["Arsip", "Tersimpan per kategori, tahun, dan NOKOL"],
];

export default function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [caps, setCaps] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<{ user: User }>("/auth/login", { json: { username, password } });
      onLogin(result.user);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <div className={`login${busy ? " is-busy" : ""}${error ? " is-error" : ""}`}>
      <section className="hero">
        <img className="logo" src="/brand/logo_sedia.svg" alt="SEDIA" />
        <header className="pitch"><h1>Dokumen siap saat dicari</h1><p>Sistem Elektronik Dokumen, Informasi, dan Arsip</p></header>
        {/* Logo SEDIA diperbesar menjadi lemari arsip. Laci tengah bergeser ke kanan, ke arah form. */}
        <div className="cabinet" aria-hidden="true">
          {DRAWERS.map(([name, text], i) => (
            <div key={name} className={`drawer${i === 1 ? " open" : ""}`}>
              {i === 1 && <div className="tabs"><span>NOKOL</span><span>Perusahaan</span><span>Periode</span></div>}
              <div><b>{name}</b><small>{text}</small></div><i />
            </div>
          ))}
        </div>
        <p className="foot">Aplikasi internal SIMPONI DPLK BNI</p>
      </section>
      <section className="gate">
        <form onSubmit={submit}>
          <div className="logos"><img src="/brand/logo_bni.png" alt="BNI" /><img src="/brand/logo_simponi.svg" alt="BNI Simponi" /></div>
          <div><h2>Masuk ke aplikasi SEDIA</h2><p className="muted">Gunakan NPP dan password Anda</p></div>
          {error && <Note tone="bad" icon="stop">{error}</Note>}
          <label className="field"><span>NPP</span>
            <input className="in npp" value={username} onChange={(e) => setUsername(e.target.value)} inputMode="numeric" autoComplete="username" required autoFocus />
          </label>
          <div onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))} onBlur={() => setCaps(false)}>
            <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" required />
            {caps && <p className="caps" role="status">Caps Lock sedang aktif</p>}
          </div>
          <button className={`btn primary${busy ? " loading" : ""}`} disabled={busy}>{busy ? "Memeriksa…" : "Masuk"}</button>
          <p className="small muted">Lupa password? Hubungi Administrator.</p>
        </form>
      </section>
    </div>
  );
}
