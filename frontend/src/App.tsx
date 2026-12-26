import { useEffect, useState } from "react";
import { api } from "./api";
import Mark from "./lib/Mark";
import Categories from "./pages/Categories";
import Login from "./pages/Login";
import MasterNokol from "./pages/MasterNokol";
import Upload from "./pages/Upload";
import Users from "./pages/Users";
import type { Role, User } from "./types";

const PAGES: { path: string; label: string; roles: Role[] }[] = [
  { path: "upload", label: "Upload Documents", roles: ["admin", "operator"] },
  { path: "nokol", label: "Master NOKOL", roles: ["admin", "operator", "viewer"] },
  { path: "categories", label: "Kategori", roles: ["admin", "operator", "viewer"] },
  { path: "users", label: "Pengguna", roles: ["admin"] },
];

const ROLE_LABEL: Record<Role, string> = { admin: "Administrator", operator: "Operator", viewer: "Viewer" };

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [route, setRoute] = useState(location.hash.slice(2));

  useEffect(() => {
    api<User>("/auth/me").then(setUser).catch(() => setUser(null)).finally(() => setChecking(false));
    const onHash = () => setRoute(location.hash.slice(2));
    const onUnauthorized = () => setUser(null);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("dms:unauthorized", onUnauthorized);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("dms:unauthorized", onUnauthorized);
    };
  }, []);

  if (checking) return <div className="splash" role="status"><Mark size={96} loop /><span>Memuat…</span></div>;
  if (!user) return <Login onLogin={setUser} />;

  // Menyembunyikan menu hanya demi kenyamanan; izin tetap diperiksa di backend.
  const allowed = PAGES.filter((p) => p.roles.includes(user.role));
  const page = allowed.find((p) => p.path === route) ?? allowed[0];

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    setUser(null);
  }

  return (
    <div className="app">
      <aside>
        <h1><img src="/brand/logo_moda_gelap.svg" alt="MODA" /><span>DMS SIMPONI DPLK</span></h1>
        <nav>
          {allowed.map((p) => (
            <a key={p.path} href={`#/${p.path}`} aria-current={p === page ? "page" : undefined}>{p.label}</a>
          ))}
        </nav>
      </aside>
      <div>
        <header>
          <span>{user.full_name} <span className="mute">· {ROLE_LABEL[user.role]}</span></span>
          <button onClick={logout}>Keluar</button>
        </header>
        <main key={page.path} className="page">
          <h2>{page.label}</h2>
          {page.path === "upload" && <Upload user={user} />}
          {page.path === "nokol" && <MasterNokol user={user} />}
          {page.path === "categories" && <Categories user={user} />}
          {page.path === "users" && <Users me={user} />}
        </main>
      </div>
    </div>
  );
}
