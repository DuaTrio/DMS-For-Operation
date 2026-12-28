import { FormEvent, useEffect, useRef, useState } from "react";
import { api } from "../api";
import ActionMenu from "../components/ActionMenu";
import Dialog from "../components/ConfirmDialog";
import Icon from "../components/Icon";
import RenameCompanyDialog from "../components/RenameCompanyDialog";
import { Clip, Empty, Highlight, Note, TableState } from "../components/ui";
import Messages from "../lib/Messages";
import Pager from "../lib/Pager";
import { useAction } from "../lib/useAction";
import type { Company, Nokol, Paged, User } from "../types";

interface ImportResult { created_nokol: number; created_companies: number; skipped_existing: number; errors: { line: number; reason: string }[]; error_count: number }

export default function MasterNokol({ user }: { user: User }) {
  const canEdit = user.role !== "viewer";
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<"one" | "csv">("one");
  const fileInput = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<Paged<Nokol> | null>(null);
  const [version, setVersion] = useState(0);
  const [nokol, setNokol] = useState("");
  const [company, setCompany] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [rowErrors, setRowErrors] = useState<ImportResult["errors"]>([]);
  const { error, notice, busy, run } = useAction();
  const [modal, setModal] = useState<{ kind: "rename" | "off"; row: Nokol } | null>(null);

  useEffect(() => {
    let current = true; // abaikan respons lama bila ketikan sudah berubah
    api<Paged<Nokol>>(`/master/nokol?q=${encodeURIComponent(q)}&page=${page}&size=25`)
      .then((r) => { if (current) { setData(r); setFailed(false); } })
      .catch(() => { if (current) { setData(null); setFailed(true); } });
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
      return `NOKOL ${nokol} ditambahkan untuk ${name}`;
    });
  }

  function setActive(row: Nokol, active: boolean) {
    run(async () => {
      await api(`/master/nokol/${row.nokol}`, { method: "PATCH", json: { is_active: active } });
      setVersion((v) => v + 1);
      return `NOKOL ${row.nokol} ${active ? "diaktifkan kembali" : "dinonaktifkan"}`;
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
      return `Impor selesai: ${r.created_nokol} NOKOL dan ${r.created_companies} perusahaan baru, ${r.skipped_existing} sudah ada, ${r.error_count} baris salah`;
    });
  }

  const list = (
    <section className="panel">
      <div className="tools"><div className="search"><Icon name="search" />
        <input className="in" type="search" aria-label="Cari NOKOL atau perusahaan" placeholder="Cari NOKOL atau perusahaan" value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      </div>
        {canEdit && <a className="btn" href="/api/master/nokol/export" download><Icon name="download" />Unduh Excel</a>}
      </div>
      <table className="nokols">
        <thead><tr><th className="c-nokol">NOKOL</th><th>Perusahaan</th><th className="act">Aksi</th></tr></thead>
        <tbody>
          {!data && <TableState cols={3} failed={failed} onRetry={() => { setFailed(false); setVersion((v) => v + 1); }} />}
          {data?.items.map((n) => (
            <tr key={n.nokol} className={`row${n.is_active ? "" : " inactive"}`}>
              <td><span className="num clip" title={n.nokol}><Highlight text={n.nokol} term={q.trim()} /></span></td>
              <td><div className="named">
                <span className="clip" title={n.company_name}><Highlight text={n.company_name} term={q.trim()} /></span>
                {!n.is_active && <span className="tag">Nonaktif</span>}
              </div></td>
              <td className="act">
                <ActionMenu label={`Aksi untuk NOKOL ${n.nokol}`} actions={[
                  { label: "Lihat dokumen", icon: "file", run: () => { window.location.hash = `#/documents?nokol=${n.nokol}`; } },
                  ...(canEdit ? [{ label: "Ganti nama perusahaan", icon: "edit" as const, run: () => setModal({ kind: "rename", row: n }) }] : []),
                  ...(user.role === "admin" ? [n.is_active
                    ? { label: "Nonaktifkan NOKOL", icon: "stop" as const, danger: true, run: () => setModal({ kind: "off", row: n }) }
                    : { label: "Aktifkan NOKOL", icon: "ok" as const, run: () => setActive(n, true) }] : []),
                ]} />
              </td>
            </tr>
          ))}
          {data && !data.items.length && <tr><td colSpan={3}><Empty icon="hash" title={q ? "NOKOL tidak ditemukan" : "Belum ada NOKOL"} /></td></tr>}
        </tbody>
      </table>
      {data && <Pager page={page} size={data.size} total={data.total} unit="NOKOL" onPage={setPage} />}
    </section>
  );

  return (
    <>
      <Messages error={error} notice={notice} />
      {!canEdit ? list : (
        <div className="split">
          {list}
          <section className="panel form pad">
            <h2>Tambah NOKOL</h2>
            <div className="seg" role="tablist">
              <button type="button" className="tab" role="tab" aria-selected={tab === "one"} onClick={() => setTab("one")}>Satu per satu</button>
              <button type="button" className="tab" role="tab" aria-selected={tab === "csv"} onClick={() => setTab("csv")}>Impor CSV</button>
            </div>
            {tab === "one" ? (
              <form className="form" onSubmit={add}>
                <label className="field"><span>NOKOL</span>
                  <input className="in" value={nokol} onChange={(e) => setNokol(e.target.value.trim())} inputMode="numeric" required /></label>
                <label className="field"><span>Nama perusahaan</span>
                  <input className="in" value={company} onChange={(e) => setCompany(e.target.value)} required minLength={2} placeholder="mis. PT SINAR ABADI" /></label>
                <button className="btn primary" disabled={busy}>Tambah NOKOL</button>
              </form>
            ) : (
              <form className="form" onSubmit={importCsv}>
                <div className="field"><span>Isi file</span><pre className="sample">{"nokol,company\n100,PT SINAR ABADI\n101,CV KARYA MAKMUR"}</pre></div>
                <div className="pick">
                  <Clip text={file?.name ?? "Belum ada file dipilih"} />
                  <button type="button" className="btn sm" onClick={() => fileInput.current?.click()}>Pilih CSV</button>
                  <input ref={fileInput} type="file" accept=".csv" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                </div>
                <button className="btn primary" disabled={busy || !file}>Impor</button>
                {rowErrors.length > 0 && <Note tone="bad" icon="alert">{rowErrors.slice(0, 20).map((e) => <div key={e.line}>Baris {e.line}: {e.reason}</div>)}</Note>}
              </form>
            )}
          </section>
        </div>
      )}
      {modal?.kind === "rename" && (
        <RenameCompanyDialog row={modal.row} onClose={() => setModal(null)}
          onSaved={(name) => { setModal(null); run(async () => { setVersion((v) => v + 1); return `Nama perusahaan disimpan: ${name}`; }); }} />
      )}
      {modal?.kind === "off" && (
        <Dialog title="Nonaktifkan NOKOL?" confirmLabel="Nonaktifkan" onClose={() => setModal(null)} onConfirm={() => setActive(modal.row, false)}>
          <p><b>{modal.row.nokol}</b>, {modal.row.company_name}</p>
          <p>NOKOL ini tidak bisa dipilih untuk upload baru. Dokumen yang sudah tersimpan tetap ada, dan NOKOL bisa diaktifkan kembali.</p>
        </Dialog>
      )}
    </>
  );
}
