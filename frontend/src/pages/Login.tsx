import { FormEvent, useState } from "react";
import { api, errorText } from "../api";
import Mark from "../lib/Mark";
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
        <Mark size={132} />
        <h1>MODA</h1>
        <p>Pusat pengelolaan dokumen SIMPONI DPLK</p>
        <ul>
          <li>Unggah massal dan penamaan otomatis</li>
          <li>Folder rapi per jenis, tahun, dan perusahaan</li>
          <li>Setiap tindakan penting tercatat</li>
        </ul>
      </section>
      <form className={`card${error ? " shake" : ""}`} onSubmit={submit}>
        <div className="partners">
          <img src="/brand/logo_bni.png" alt="BNI" />
          <img src="/brand/logo_simponi.svg" alt="BNI Simponi" />
        </div>
        <h2>Masuk ke akun Anda</h2>
        {error && <div className="alert error" role="alert">{error}</div>}
        <label className="field">Username
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus />
        </label>
        <label className="field">Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        <button className={`primary${busy ? " loading" : ""}`} disabled={busy}>{busy ? "Memeriksa…" : "Masuk"}</button>
      </form>
    </div>
  );
}
