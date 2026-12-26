import { DragEvent, useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, errorText } from "../api";
import { clientRef, formatSize, fromDrop, fromFileList, MONTHS, PickedFile, pool } from "../lib/files";
import Messages from "../lib/Messages";
import Pager from "../lib/Pager";
import { useAction } from "../lib/useAction";
import type { Batch, Category, Item, ItemStatus, Nokol, Paged, User } from "../types";

const STATUS: Record<ItemStatus, [string, string]> = {
  ready: ["ok", "Siap"], pending_classification: ["wait", "Perlu klasifikasi"], duplicate: ["wait", "Duplikat"],
  invalid: ["bad", "Tidak valid"], queued: ["idle", "Antre"], processing: ["idle", "Diproses"],
  success: ["ok", "Tersimpan"], failed: ["bad", "Gagal"], skipped: ["idle", "Dilewati"],
};
const EDITABLE: ItemStatus[] = ["pending_classification", "ready", "duplicate", "failed"];
const SIZE = 50;
const NO_CHANGE = { category_id: "", month: "", year: "", nokol: "" };
const isZip = (p: PickedFile) => p.file.name.toLowerCase().endsWith(".zip");

export default function Upload({ user }: { user: User }) {
  const storageKey = `dms-batch-${user.id}`;
  const [batchId, setBatchId] = useState(() => localStorage.getItem(storageKey));
  const [batch, setBatch] = useState<Batch | null>(null);
  const [rows, setRows] = useState<Paged<Item> | null>(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState(NO_CHANGE);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suggestions, setSuggestions] = useState<Nokol[]>([]);
  const [sending, setSending] = useState<{ done: number; total: number } | null>(null);
  const [unsent, setUnsent] = useState<{ picked: PickedFile; reason: string }[]>([]);
  const [over, setOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const queue = useRef<PickedFile[]>([]);
  const total = useRef(0);
  const running = useRef(false);
  const openBatch = useRef<string | null>(null);
  const { error, notice, busy, run } = useAction();

  const forget = useCallback(() => {
    openBatch.current = null;
    localStorage.removeItem(storageKey);
    setBatchId(null);
    setBatch(null);
    setRows(null);
    setSelected(new Set());
    setUnsent([]);
    setPage(1);
    setFilter("");
  }, [storageKey]);

  const refresh = useCallback(async (id: string) => {
    try {
      const [summary, items] = await Promise.all([
        api<Batch>(`/uploads/${id}`),
        api<Paged<Item>>(`/uploads/${id}/items?page=${page}&size=${SIZE}&status=${filter}`),
      ]);
      setBatch(summary);
      setRows(items);
      openBatch.current = summary.status === "open" ? summary.id : null;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) forget();
      else throw e;
    }
  }, [page, filter, forget]);

  useEffect(() => { api<Category[]>("/categories").then((c) => setCategories(c.filter((x) => x.is_active))).catch(() => undefined); }, []);
  useEffect(() => { if (batchId) run(() => refresh(batchId)); }, [batchId, refresh]);

  // Selama worker bekerja, ringkasan diperiksa berkala.
  useEffect(() => {
    if (!batchId || !batch?.in_progress) return;
    const timer = setTimeout(() => refresh(batchId).catch(() => setBatch((b) => (b ? { ...b } : b))), 1000);
    return () => clearTimeout(timer);
  }, [batchId, batch, refresh]);

  // Menutup tab saat mengunggah akan memutus kiriman.
  useEffect(() => {
    if (!sending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sending]);

  // File yang dipilih saat kiriman masih berjalan masuk antrean, tidak boleh hilang.
  async function send(picked: PickedFile[]) {
    if (!picked.length) return;
    queue.current.push(...picked);
    total.current += picked.length;
    setSending((s) => ({ done: s?.done ?? 0, total: total.current }));
    if (running.current) return;
    running.current = true;

    await run(async () => {
      const failures: { picked: PickedFile; reason: string }[] = [];
      let done = 0;
      try {
        do {
          const chunk = queue.current.splice(0);
          let id = openBatch.current;
          if (!id) {
            try {
              const source = chunk.some(isZip) ? "zip" : chunk.some((p) => p.path.includes("/")) ? "folder" : "files";
              id = (await api<Batch>("/uploads", { json: { source } })).id;
            } catch (e) {
              setUnsent([...chunk, ...queue.current.splice(0)].map((p) => ({ picked: p, reason: errorText(e) })));
              throw e;
            }
            openBatch.current = id;
            localStorage.setItem(storageKey, id);
            setBatchId(id);
          }
          await pool(chunk, 4, async (p) => {
            const form = new FormData();
            form.append("file", p.file);
            if (!isZip(p)) {
              form.append("relative_path", p.path);
              form.append("client_ref", clientRef(p));
            }
            try {
              await api(`/uploads/${id}/${isZip(p) ? "zip" : "files"}`, { form });
            } catch (e) {
              failures.push({ picked: p, reason: errorText(e) });
            }
            setSending({ done: ++done, total: total.current });
          });
          setUnsent([...failures]);
          await refresh(id);
        } while (queue.current.length);
      } finally {
        running.current = false;
        total.current = 0;
        setSending(null);
      }
    });
  }

  const act = (path: string, message: (r: { queued?: number }) => string) => run(async () => {
    const result = await api<{ queued?: number }>(`/uploads/${batchId}/${path}`, { method: "POST" });
    setSelected(new Set());
    await refresh(batchId!);
    return message(result);
  });

  const patch = (body: object) => run(async () => {
    const r = await api<{ updated: number; skipped: number }>(`/uploads/${batchId}/items`, {
      method: "PATCH", json: { item_ids: [...selected], ...body },
    });
    setSelected(new Set());
    setEdit(NO_CHANGE);
    await refresh(batchId!);
    return `${r.updated} item diperbarui${r.skipped ? `, ${r.skipped} tidak bisa diubah` : ""}.`;
  });

  function apply() {
    const body: Record<string, number | string> = {};
    if (edit.category_id) body.category_id = Number(edit.category_id);
    if (edit.month) body.month = Number(edit.month);
    if (edit.year) body.year = Number(edit.year);
    if (edit.nokol) body.nokol = edit.nokol.trim();
    patch(body);
  }

  const selectAll = () => run(async () => {
    const ids: string[] = [];
    for (let p = 1; ; p++) {
      const r = await api<Paged<Item>>(`/uploads/${batchId}/items?page=${p}&size=200&status=${filter}`);
      ids.push(...r.items.filter((i) => EDITABLE.includes(i.status)).map((i) => i.id));
      if (p * 200 >= r.total) break;
    }
    setSelected(new Set(ids.slice(0, 5000)));
  });

  function searchNokol(value: string) {
    setEdit((e) => ({ ...e, nokol: value }));
    api<Paged<Nokol>>(`/master/nokol?q=${encodeURIComponent(value)}&size=20`).then((r) => setSuggestions(r.items)).catch(() => undefined);
  }

  const toggle = (id: string) => setSelected((old) => {
    const next = new Set(old);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  async function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    send(await fromDrop(event.dataTransfer));
  }

  const counts = batch?.counts ?? {};
  const open = batch?.status === "open";
  const working = busy || !!sending || !!batch?.in_progress;
  const finished = (counts.success ?? 0) + (counts.failed ?? 0);
  const year = new Date().getFullYear();

  return (
    <>
      <Messages error={error} notice={notice} />
      <div className={`drop${over ? " over" : ""}`} onDrop={drop}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}>
        <svg className="drop-icon" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path className="arrow" d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5" />
          <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        </svg>
        <b>{over ? "Lepaskan untuk mengunggah" : "Tarik file, folder, atau ZIP ke sini"}</b>
        <div className="mute">xlsx, xls, csv, pdf, docx · maksimal 50 MB per file. File belum dipindahkan ke folder final sebelum Anda konfirmasi.</div>
        <div className="row">
          <button disabled={!!sending} onClick={() => fileInput.current?.click()}>Pilih file atau ZIP</button>
          <button disabled={!!sending} onClick={() => folderInput.current?.click()}>Pilih folder</button>
        </div>
        <input ref={fileInput} type="file" multiple hidden accept=".xlsx,.xls,.csv,.pdf,.docx,.zip"
          onChange={(e) => { send(fromFileList(e.target.files!)); e.target.value = ""; }} />
        <input ref={folderInput} type="file" hidden {...{ webkitdirectory: "" }}
          onChange={(e) => { send(fromFileList(e.target.files!)); e.target.value = ""; }} />
      </div>

      {sending && (
        <div className="card" role="status">
          Mengunggah {sending.done} dari {sending.total}
          <progress value={sending.done} max={sending.total} />
        </div>
      )}
      {unsent.length > 0 && !sending && (
        <div className="alert error">
          <b>{unsent.length} file gagal dikirim.</b>
          {unsent.slice(0, 5).map((u) => <div key={u.picked.path}>{u.picked.path}: {u.reason}</div>)}
          <button style={{ marginTop: 8 }} onClick={() => send(unsent.map((u) => u.picked))}>Kirim ulang yang gagal</button>
        </div>
      )}

      {batch && rows && (
        <div className="card">
          <h3>{batch.status === "cancelled" ? "Batch dibatalkan" : "Upload Preview"} · {batch.total} file</h3>
          <div className="row">
            <button aria-pressed={!filter} onClick={() => { setFilter(""); setPage(1); }}>Semua ({batch.total})</button>
            {(Object.keys(STATUS) as ItemStatus[]).filter((s) => counts[s]).map((s) => (
              <button key={s} aria-pressed={filter === s} onClick={() => { setFilter(s); setPage(1); setSelected(new Set()); }}>
                <span key={counts[s]} className={`badge pop ${STATUS[s][0]}`}>{counts[s]} {STATUS[s][1]}</span>
              </button>
            ))}
          </div>

          {!!batch.in_progress && (
            <div role="status">Memproses, {batch.in_progress} tersisa. Anda boleh menutup halaman ini.
              <progress value={finished} max={finished + batch.in_progress} />
            </div>
          )}
          {finished > 0 && !batch.in_progress && (
            <div className="alert info">
              Laporan: {batch.total} diproses · {counts.success ?? 0} berhasil · {counts.failed ?? 0} gagal ·{" "}
              {counts.pending_classification ?? 0} perlu klasifikasi · {counts.duplicate ?? 0} duplikat · {formatSize(batch.stored_bytes)} tersimpan
            </div>
          )}

          {open && selected.size > 0 && (
            <div className="row" aria-label="Edit massal">
              <b>{selected.size} dipilih:</b>
              <select aria-label="Jenis dokumen" value={edit.category_id} onChange={(e) => setEdit({ ...edit, category_id: e.target.value })}>
                <option value="">Jenis (tetap)</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
              </select>
              <select aria-label="Bulan" value={edit.month} onChange={(e) => setEdit({ ...edit, month: e.target.value })}>
                <option value="">Bulan (tetap)</option>
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
              <select aria-label="Tahun" value={edit.year} onChange={(e) => setEdit({ ...edit, year: e.target.value })}>
                <option value="">Tahun (tetap)</option>
                {Array.from({ length: 8 }, (_, i) => year + 2 - i).map((y) => <option key={y}>{y}</option>)}
              </select>
              <input aria-label="NOKOL" placeholder="NOKOL (tetap)" list="nokol-options" value={edit.nokol}
                onChange={(e) => searchNokol(e.target.value)} />
              <datalist id="nokol-options">
                {suggestions.map((n) => <option key={n.nokol} value={n.nokol}>{n.company_name}</option>)}
              </datalist>
              <button className="primary" disabled={busy || !Object.values(edit).some(Boolean)} onClick={apply}>Terapkan</button>
              {!!counts.duplicate && <button disabled={busy} onClick={() => patch({ keep_duplicate: true })}>Tetap simpan duplikat</button>}
              <button onClick={() => setSelected(new Set())}>Kosongkan pilihan</button>
            </div>
          )}

          <div className="row">
            {open && <button disabled={busy} onClick={selectAll}>Pilih semua{filter ? " pada filter ini" : ""}</button>}
          </div>

          <div className="wrap">
            <table>
              <thead><tr><th><span className="mute">Pilih</span></th><th>Status</th><th>Nama asli</th><th>Jenis</th><th>Periode</th><th>NOKOL · Perusahaan</th><th>Nama usulan dan folder tujuan</th></tr></thead>
              <tbody>
                {rows.items.map((i) => (
                  <tr key={i.id}>
                    <td><input type="checkbox" aria-label={`Pilih ${i.original_filename}`} checked={selected.has(i.id)}
                      disabled={!open || !EDITABLE.includes(i.status)} onChange={() => toggle(i.id)} /></td>
                    <td><span key={i.status} className={`badge pop ${STATUS[i.status][0]}`}>{STATUS[i.status][1]}</span></td>
                    <td className="name">{i.original_filename}<div className="mute">{formatSize(i.size_bytes)}</div></td>
                    <td>{i.category ?? "—"}</td>
                    <td>{i.month ? MONTHS[i.month - 1] : "—"} {i.year ?? ""}</td>
                    <td>{i.nokol ?? "—"}<div className="mute">{i.company}</div></td>
                    <td className="name">
                      {i.proposed_filename ?? "—"}
                      <div className="mute">{i.target_folder}</div>
                      {i.message && <div className="mute"><b>{i.message}</b></div>}
                    </td>
                  </tr>
                ))}
                {!rows.items.length && <tr><td colSpan={7}>Tidak ada file pada tampilan ini.</td></tr>}
              </tbody>
            </table>
          </div>
          <Pager page={page} size={SIZE} total={rows.total} onPage={setPage} />

          <div className="row" style={{ marginTop: 12 }}>
            {open && <button className="primary" disabled={working || !counts.ready}
              onClick={() => act("confirm", (r) => `${r.queued} file masuk antrean.`)}>Konfirmasi dan simpan {counts.ready ?? 0} file</button>}
            {open && !!counts.failed && <button disabled={working} onClick={() => act("retry", (r) => `${r.queued} file diulang.`)}>Retry yang gagal</button>}
            <a className="btn" href={`/api/uploads/${batch.id}/report.csv`} download>Unduh laporan CSV</a>
            {open && <button disabled={working}
              onClick={() => confirm("Batalkan batch? File yang belum tersimpan akan dibuang. File yang sudah tersimpan tetap ada.") && act("cancel", () => "Batch dibatalkan.")}>Batalkan batch</button>}
            <button disabled={!!sending} onClick={forget}>Mulai batch baru</button>
          </div>
        </div>
      )}
    </>
  );
}
