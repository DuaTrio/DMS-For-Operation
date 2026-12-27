import { FormEvent, useEffect, useState } from "react";
import { api } from "../api";
import Messages from "../lib/Messages";
import Pager from "../lib/Pager";
import { useAction } from "../lib/useAction";
import type { Company, Nokol, Paged, User } from "../types";

interface ImportResult { created_nokol: number; created_companies: number; skipped_existing: number; errors: { line: number; reason: string }[]; error_count: number }

export default function MasterNokol({ user }: { user: User }) {
  const canEdit = user.role !== "viewer";
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<Nokol> | null>(null);
  const [version, setVersion] = useState(0);
  const [nokol, setNokol] = useState("");
  const [company, setCompany] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [rowErrors, setRowErrors] = useState<ImportResult["errors"]>([]);
  const { error, notice, busy, run } = useAction();

  useEffect(() => {
    let current = true; // abaikan respons lama bila ketikan sudah berubah
    api<Paged<Nokol>>(`/master/nokol?q=${encodeURIComponent(q)}&page=${page}&size=25`)
      .then((r) => current && setData(r))
      .catch(() => current && setData(null));
    return () => { current = false; };
  }, [q, page, version]);

  function add(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      const name = company.trim().replace(/\s+/g, " ").toUpperCase();
      const found = await api<Paged<Company>>(`/master/companies?q=${encodeURIComponent(name)}&size=200`);
      const existing = found.items.find((c) => c.name === name);
      const id = existing?.id ?? (await api<Company>("/master/companies", { json: { name } })).id;
      await api("/master/nokol", { json: { nokol, company_id: id } });
      setNokol("");
      setCompany("");
      setVersion((v) => v + 1);
      return `NOKOL ${nokol} ditambahkan untuk ${name}.`;
    });
  }

  function importCsv(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setRowErrors([]);
    run(async () => {
      const form = new FormData();
      form.append("file", file);
      const r = await api<ImportResult>("/master/nokol/import", { form });
      setRowErrors(r.errors);
      setVersion((v) => v + 1);
      return `Impor selesai: ${r.created_nokol} NOKOL dan ${r.created_companies} perusahaan baru, ${r.skipped_existing} sudah ada, ${r.error_count} baris salah.`;
    });
  }

  return (
    <>
      <Messages error={error} notice={notice} />
      {rowErrors.length > 0 && (
        <div className="alert error">{rowErrors.slice(0, 20).map((e) => <div key={e.line}>Baris {e.line}: {e.reason}</div>)}</div>
      )}
      {canEdit && (
        <>
          <form className="card row" onSubmit={add}>
            <label className="field">NOKOL<input value={nokol} onChange={(e) => setNokol(e.target.value.trim())} inputMode="numeric" required /></label>
            <label className="field">Nama perusahaan<input value={company} onChange={(e) => setCompany(e.target.value)} required minLength={2} /></label>
            <button className="primary" disabled={busy} style={{ alignSelf: "end" }}>Tambah NOKOL</button>
          </form>
          <form className="card row" onSubmit={importCsv}>
            <label className="field">Impor CSV (kolom: nokol, company)<input type="file" accept=".csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
            <button disabled={busy || !file} style={{ alignSelf: "end" }}>Impor</button>
          </form>
        </>
      )}
      <div className="card">
        <div className="row">
          <input type="search" aria-label="Cari NOKOL atau perusahaan" placeholder="Cari NOKOL atau perusahaan" value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <span className="mute">{data?.total ?? 0} NOKOL</span>
        </div>
        <div className="wrap">
          <table>
            <thead><tr><th>NOKOL</th><th>Perusahaan</th></tr></thead>
            <tbody>
              {data?.items.map((n) => <tr key={n.nokol}><td>{n.nokol}</td><td>{n.company_name}</td></tr>)}
              {data && !data.items.length && <tr><td colSpan={2}>Tidak ada data.</td></tr>}
            </tbody>
          </table>
        </div>
        {data && <Pager page={page} size={data.size} total={data.total} onPage={setPage} />}
      </div>
    </>
  );
}
