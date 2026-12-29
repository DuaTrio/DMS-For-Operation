import { useEffect, useState } from "react";
import { api } from "./api";
import Icon from "./components/Icon";
import Shell from "./components/Shell";
import { Empty } from "./components/ui";
import Mark from "./lib/Mark";
import { PAGES } from "./lib/pages";
import Categories from "./pages/Categories";
import Documents from "./pages/Documents";
import Login from "./pages/Login";
import MasterNokol from "./pages/MasterNokol";
import Upload from "./pages/Upload";
import Users from "./pages/Users";
import type { User } from "./types";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [address, setAddress] = useState(location.hash.slice(2));

  useEffect(() => {
    api<User>("/auth/me").then(setUser).catch(() => setUser(null)).finally(() => setChecking(false));
    const onHash = () => setAddress(location.hash.slice(2));
    const onUnauthorized = () => setUser(null);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("dms:unauthorized", onUnauthorized);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("dms:unauthorized", onUnauthorized);
    };
  }, []);

  if (checking) return <div className="splash" role="status"><Mark size={72} loop /><span>Memuat…</span></div>;
  if (!user) return <Login onLogin={setUser} />;

  // Menyembunyikan menu hanya demi kenyamanan; izin tetap diperiksa di backend.
  const allowed = PAGES.filter((p) => p.roles.includes(user.role));
  const [route, query = ""] = address.split("?");
  // Alamat kosong membuka halaman pertama; alamat lain yang tidak cocok tidak dialihkan diam-diam.
  // Hanya halaman Pengguna yang punya sub-alamat (users/new, users/{id}/edit).
  const section = route.startsWith("users/") ? "users" : route;
  const page = route ? allowed.find((p) => p.path === section) : allowed[0];
  const denied = PAGES.some((p) => p.path === section);
  const sub = page?.path === "users" ? route.slice("users/".length) : "";

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    setUser(null);
  }

  return (
    <Shell user={user} path={page?.path} onLogout={logout}
      title={!page ? (denied ? "Tidak punya akses" : "Halaman tidak ditemukan") : sub ? (sub === "new" ? "Tambah Pengguna" : "Edit Pengguna") : page.label}
      crumb={sub ? <a href="#/users">Pengguna</a> : undefined}
      action={page?.path === "users" && !sub
        ? <a className="btn primary" href="#/users/new" aria-label="Tambah Pengguna"><Icon name="plus" /><span>Tambah Pengguna</span></a> : undefined}>
      {!page && (
        <section className="panel">
          <Empty icon={denied ? "stop" : "search"} title={denied ? "Role Anda tidak bisa membuka halaman ini" : "Alamat ini tidak ada"}
            action={<a className="btn" href={`#/${allowed[0].path}`}>Buka {allowed[0].label}</a>} />
        </section>
      )}
      {page?.path === "documents" && <Documents key={address} me={user} nokol={new URLSearchParams(query).get("nokol") ?? ""} />}
      {page?.path === "history" && <Documents key="history" me={user} history={user.role} />}
      {page?.path === "upload" && <Upload user={user} />}
      {page?.path === "nokol" && <MasterNokol user={user} />}
      {page?.path === "categories" && <Categories />}
      {page?.path === "users" && <Users me={user} sub={sub} />}
    </Shell>
  );
}
