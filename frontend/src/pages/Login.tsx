import { FormEvent, useState } from "react";
import { api, errorText } from "../api";
import PasswordField from "../components/PasswordField";
import { Note } from "../components/ui";
import type { User } from "../types";

export default function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
    <div className="login">
      <section className="hero">
        <svg className="bg" viewBox="6 8 52 48" aria-hidden="true"><path fill="currentColor" fillRule="evenodd" d="M10 8H42a4 4 0 0 1 4 4V22H6V12a4 4 0 0 1 4-4ZM19 13.25V16.75H33V13.25ZM18 25H54a4 4 0 0 1 4 4V35a4 4 0 0 1-4 4H18ZM31 30.25V33.75H45V30.25ZM6 42H46V52a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4ZM19 47.25V50.75H33V47.25Z" /></svg>
        <img className="logo" src="/brand/logo_sedia_gelap.svg" alt="SEDIA" />
        <div className="pitch"><h1>Dokumen siap saat dicari</h1><p>Sistem Elektronik Dokumen, Informasi, dan Arsip untuk SIMPONI DPLK</p></div>
      </section>
      <section className="gate">
        <form onSubmit={submit}>
          <div className="logos"><img src="/brand/logo_bni.png" alt="BNI" /><img src="/brand/logo_simponi.svg" alt="BNI Simponi" /></div>
          <h2>Masuk ke aplikasi SEDIA</h2>
          {error && <Note tone="bad" icon="stop">{error}</Note>}
          <label className="field"><span>NPP</span>
            <input className="in" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus />
          </label>
          <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" required />
          <button className={`btn primary${busy ? " loading" : ""}`} disabled={busy}>{busy ? "Memeriksa…" : "Masuk"}</button>
          <p className="small muted">Lupa password? Hubungi Administrator.</p>
        </form>
      </section>
    </div>
  );
}
