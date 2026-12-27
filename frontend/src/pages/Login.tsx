import { FormEvent, useState } from "react";
import { api, errorText } from "../api";
import { FolderPath, NameLabel } from "../components/NameParts";
import PasswordField from "../components/PasswordField";
import { DocIcon, Note } from "../components/ui";
import type { User } from "../types";

const EXAMPLE = { category: "SETORAN", nokol: "92", month: 7, year: 2026, company: "PT KARYA BERSAMA" };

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
        <svg className="bg" viewBox="0 0 120 100" aria-hidden="true"><path fill="currentColor" d="M0 0H24L77 53L60 70L24 34V100H0ZM120 0H96L43 53L60 70L96 34V100H120Z" /></svg>
        <img className="logo" src="/brand/logo_moda_gelap.svg" alt="MODA" />
        <h1>Pusat pengelolaan dokumen SIMPONI DPLK</h1>
        <div className="demo" aria-hidden="true">
          <div className="raw"><DocIcon filename="a.docx" /><span>setoran_juli_2026_92.docx</span></div>
          <NameLabel parts={EXAMPLE} brief />
          <FolderPath parts={EXAMPLE} />
        </div>
      </section>
      <section className="gate">
        <form onSubmit={submit}>
          <div className="logos"><img src="/brand/logo_bni.png" alt="BNI" /><img src="/brand/logo_simponi.svg" alt="BNI Simponi" /></div>
          <h2>Masuk ke MODA</h2>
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
