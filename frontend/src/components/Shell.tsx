import { ReactNode, useEffect, useRef, useState } from "react";
import { initials } from "../lib/format";
import { PAGES, ROLES } from "../lib/pages";
import type { User } from "../types";
import ActionMenu from "./ActionMenu";
import Icon from "./Icon";

const RAIL_KEY = "sedia-menu-ringkas";

export default function Shell({ user, path, title, crumb, action, onLogout, children }: {
  user: User; path?: string; title: string; crumb?: ReactNode; action?: ReactNode; onLogout: () => void; children: ReactNode;
}) {
  // Tanpa pilihan pengguna, layar kecil memakai menu ringkas supaya tabel mendapat ruang.
  const [rail, setRail] = useState(() => (localStorage.getItem(RAIL_KEY) ?? String(innerWidth < 1320)) === "true");
  const [drawer, setDrawer] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const side = useRef<HTMLElement>(null);
  const pages = PAGES.filter((p) => p.roles.includes(user.role));
  const groups = [...new Set(pages.map((p) => p.group))];
  const role = ROLES[user.role].label;

  useEffect(() => setDrawer(false), [path]);
  useEffect(() => { if (drawer) side.current?.querySelector<HTMLElement>("nav a")?.focus(); }, [drawer]);

  function toggleRail() {
    localStorage.setItem(RAIL_KEY, String(!rail));
    setRail(!rail);
  }

  return (
    <div className={`shell${rail ? " rail" : ""}${drawer ? " nav-open" : ""}`}>
      <aside className="side" ref={side} onKeyDown={(e) => { if (e.key === "Escape" && drawer) { setDrawer(false); opener.current?.focus(); } }}>
        <a className="brand" href={`#/${pages[0].path}`}>
          <img className="full" src="/brand/logo_sedia_gelap.svg" alt="SEDIA" /><img className="sym" src="/brand/simbol_sedia_gelap.svg" alt="SEDIA" />
          <span>DMS SIMPONI DPLK</span>
        </a>
        <nav aria-label="Menu utama">
          {groups.map((g) => (
            <div key={g}>
              {pages.filter((p) => p.group === g).map((p) => (
                <a key={p.path} className="nav" href={`#/${p.path}`} title={p.label} aria-label={p.label} aria-current={p.path === path ? "page" : undefined}
                  onClick={() => setDrawer(false)}>
                  <Icon name={p.icon} /><span>{p.label}</span><i className="pt" />
                </a>
              ))}
            </div>
          ))}
        </nav>
        <button type="button" className="btn fold sm" aria-label={rail ? "Lebarkan menu" : "Ciutkan menu"} title={rail ? "Lebarkan menu" : undefined}
          onClick={toggleRail}><Icon name="side" /><span>Ciutkan menu</span></button>
      </aside>
      {drawer && <div className="scrim" onClick={() => setDrawer(false)} />}
      <div className="body">
        <header className="top">
          <button type="button" ref={opener} className="btn icon menu-btn" aria-label="Buka menu" aria-expanded={drawer} onClick={() => setDrawer(true)}><Icon name="menu" /></button>
          <div className="ttl">{crumb && <nav aria-label="Lokasi">{crumb}</nav>}<h1>{title}</h1></div>
          {action}
          <ActionMenu label={`Akun ${user.full_name}`} className="acct" actions={[{ label: "Keluar", icon: "out", run: onLogout }]}
            trigger={<>
              <span className="ini">{initials(user.full_name)}</span>
              <span className="who"><b className="clip">{user.full_name}</b>{role !== user.full_name && <span>{role}</span>}</span>
              <Icon name="down" />
            </>} />
        </header>
        <main className="content" id="main"><div className="page">{children}</div></main>
      </div>
    </div>
  );
}
