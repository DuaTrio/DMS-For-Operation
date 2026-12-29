import { DragEvent, Fragment, useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, errorText } from "../api";
import Dialog from "../components/ConfirmDialog";
import Icon, { IconName } from "../components/Icon";
import { NameValue } from "../components/NameFields";
import { FolderPath, missingParts, NameDraft, NameLabel } from "../components/NameParts";
import { Clip, DocIcon, Empty, FileName, Note, Status, Tone } from "../components/ui";
import UploadEditor from "../components/UploadEditor";
import { clientRef, formatSize, fromDrop, fromFileList, PickedFile, pool } from "../lib/files";
import { formatNumber } from "../lib/format";
import Messages from "../lib/Messages";
import Pager from "../lib/Pager";
import { useAction } from "../lib/useAction";
import type { Batch, Category, Item, ItemStatus, Paged, User } from "../types";

const STATUS: Record<ItemStatus, [Tone, IconName, string]> = {
  ready: ["ok", "ok", "Siap"], pending_classification: ["bad", "alert", "Nama Belum Sesuai"], duplicate: ["warn", "copy", "Duplikat"],
  invalid: ["bad", "stop", "Tidak valid"], queued: ["idle", "history", "Antre"], processing: ["idle", "history", "Diproses"],
  success: ["ok", "ok", "Tersimpan"], failed: ["bad", "stop", "Gagal"], skipped: ["idle", "minus", "Tidak disertakan"],
};
const STEPS = ["Pilih file", "Lengkapi nama", "Simpan"];
const EXAMPLE = { category: "SETORAN", nokol: "92", month: 7, year: 2026, company: "PT KARYA BERSAMA" };
const EDITABLE: ItemStatus[] = ["pending_classification", "ready", "duplicate", "failed"];
const SIZE = 50;
const canInclude = (s: ItemStatus) => EDITABLE.includes(s) || s === "skipped";
const toBody = (f: NameValue) => {
  const body: Record<string, number | string> = {};
  if (f.category_id) body.category_id = Number(f.category_id);
  if (f.month) body.month = Number(f.month);
  if (f.year) body.year = Number(f.year);
  if (f.nokol) body.nokol = f.nokol.trim();
  return body;
};
const isZip = (p: PickedFile) => p.file.name.toLowerCase().endsWith(".zip");

export default function Upload({ user }: { user: User }) {
  const storageKey = `dms-batch-${user.id}`;
  const [batchId, setBatchId] = useState(() => localStorage.getItem(storageKey));
  const [batch, setBatch] = useState<Batch | null>(null);
  const [rows, setRows] = useState<Paged<Item> | null>(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [review, setReview] = useState(false); // kembali ke tabel setelah hasil upload tampil
  const [discarding, setDiscarding] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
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
    setActive(null);
    setUnsent([]);
    setPage(1);
    setFilter("");
    setReview(false);
  }, [storageKey]);

  const refresh = useCallback(async (id: string) => {
    try {
      const [summary, items] = await Promise.all([
        api<Batch>(`/uploads/${id}`),
        api<Paged<Item>>(`/uploads/${id}/items?page=${page}&size=${SIZE}&status=${filter}`),
      ]);
      if (summary.status === "cancelled") { forget(); return []; } // dibatalkan dari tab lain
      setBatch(summary);
      setRows(items);
      openBatch.current = summary.id;
      return items.items;
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) throw e;
      forget();
      return [];
    }
  }, [page, filter, forget]);

  useEffect(() => { api<Category[]>("/categories").then((c) => setCategories(c.filter((x) => x.is_active))).catch(() => undefined); }, []);
  useEffect(() => { if (batchId) run(async () => { await refresh(batchId); }); }, [batchId, refresh]);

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

  // Satu tombol: ulangi yang gagal, lalu simpan yang siap.
  const upload = () => run(async () => {
    let queued = 0;
    for (const path of [batch?.counts.failed ? "retry" : "", batch?.counts.ready ? "confirm" : ""].filter(Boolean)) {
      queued += (await api<{ queued: number }>(`/uploads/${batchId}/${path}`, { method: "POST" })).queued;
    }
    setActive(null);
    setReview(false);
    setFilter("");
    setPage(1);
    await refresh(batchId!);
    return `${queued} file sedang disimpan`;
  });

  const cancel = () => run(async () => {
    if (batch) await api(`/uploads/${batchId}/cancel`, { method: "POST" });
    forget();
  });

  const patch = (ids: string[], body: object) =>
    api<{ updated: number; skipped: number }>(`/uploads/${batchId}/items`, { method: "PATCH", json: { item_ids: ids, ...body } });

  const include = (ids: string[], included: boolean) => run(async () => {
    setActive(null);
    if (ids.length) await patch(ids, { excluded: !included });
    await refresh(batchId!);
  });

  /** Menyimpan nama, lalu langsung membuka file berikutnya yang namanya belum sesuai. */
  const save = (item: Item, value: NameValue, alsoIds: string[]) => run(async () => {
    const { skipped } = await patch([item.id], { ...toBody(value), label: value.label });
    if (alsoIds.length) await patch(alsoIds, { nokol: value.nokol.trim() });
    const next = (await refresh(batchId!)).find((i) => i.status === "pending_classification" && i.id !== item.id);
    setActive(next?.id ?? null);
    return skipped ? `${item.original_filename} tidak bisa diubah` : alsoIds.length ? `NOKOL dipakai untuk ${alsoIds.length + 1} file` : undefined;
  });

  const keepDuplicate = (id: string) => run(async () => {
    await patch([id], { keep_duplicate: true });
    await refresh(batchId!);
    return "Duplikat ikut disimpan dengan nama berakhiran nomor";
  });

  // Semua file di batch (dalam filter aktif), bukan hanya halaman ini.
  async function idsWhere(test: (i: Item) => boolean, status = filter) {
    const ids: string[] = [];
    for (let p = 1; ; p++) {
      const r = await api<Paged<Item>>(`/uploads/${batchId}/items?page=${p}&size=200&status=${status}`);
      ids.push(...r.items.filter(test).map((i) => i.id));
      if (p * 200 >= r.total) break;
    }
    return ids.slice(0, 5000);
  }

  const includeAll = (included: boolean) => run(async () => { await include(await idsWhere((i) => canInclude(i.status)), included); });
  // File lain yang NOKOL-nya kosong, untuk ditawari NOKOL yang sama.
  const withoutNokol = (except: string) => idsWhere((i) => i.id !== except && !i.nokol, "pending_classification");

  async function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    send(await fromDrop(event.dataTransfer));
  }

  const counts = batch?.counts ?? {};
  const working = busy || !!sending || !!batch?.in_progress;
  const finished = (counts.success ?? 0) + (counts.failed ?? 0);
  const waiting = (counts.pending_classification ?? 0) + (counts.duplicate ?? 0);
  const sendable = (counts.ready ?? 0) + (counts.failed ?? 0);
  const view = !batch || !rows ? (batchId || sending ? "loading" : "intake") : batch.in_progress ? "storing" : finished && !review ? "done" : "edit";
  const step = { intake: 0, loading: sending ? 0 : 1, edit: 1, storing: 2, done: 3 }[view];

  const pickers = (
    <>
      <button type="button" className={`btn${view === "intake" ? " primary" : " sm"}`} disabled={!!sending} onClick={() => fileInput.current?.click()}>Pilih file atau ZIP</button>
      <button type="button" className={`btn${view === "intake" ? "" : " sm"}`} disabled={!!sending} onClick={() => folderInput.current?.click()}>Pilih folder</button>
    </>
  );
  const dropTarget = {
    onDrop: drop,
    onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(true); },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); },
  };
  const progress = (done: number, all: number) => (
    <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={all} aria-valuenow={done}><i style={{ transform: `scaleX(${all ? done / all : 0})` }} /></div>
  );

  return (
    <>
      <Messages error={active ? "" : error} notice={notice} />
      <input ref={fileInput} type="file" multiple hidden accept=".xlsx,.xls,.csv,.pdf,.docx,.zip"
        onChange={(e) => { send(fromFileList(e.target.files!)); e.target.value = ""; }} />
      <input ref={folderInput} type="file" hidden {...{ webkitdirectory: "" }}
        onChange={(e) => { send(fromFileList(e.target.files!)); e.target.value = ""; }} />

      <ol className="steps" aria-label="Tahap upload">
        {STEPS.map((name, i) => (
          <li key={name} className={i < step ? "done" : undefined} aria-current={i === step ? "step" : undefined}><span className="n">{i + 1}</span><span className="tx">{name}</span></li>
        ))}
      </ol>

      {sending && (
        <section className="panel pad form" role="status">
          <h2>Mengirim file ke server, {formatNumber(sending.done)} dari {formatNumber(sending.total)}</h2>
          {progress(sending.done, sending.total)}
          <p className="muted">Jangan menutup halaman ini sampai selesai.</p>
        </section>
      )}
      {unsent.length > 0 && !sending && (
        <Note tone="bad" icon="stop">
          <b>{unsent.length} file gagal dikirim</b>
          {unsent.slice(0, 5).map((u) => <div key={u.picked.path}>{u.picked.path}: {u.reason}</div>)}
          {unsent.length > 5 && <div>dan {unsent.length - 5} lainnya</div>}
          <button className="btn sm" onClick={() => send(unsent.map((u) => u.picked))}>Kirim ulang yang gagal</button>
        </Note>
      )}

      {view === "loading" && !sending && (
        <section className="panel">{error
          ? <Empty icon="alert" title="Data gagal dimuat" action={<button className="btn" onClick={() => run(async () => { await refresh(batchId!); })}>Coba lagi</button>} />
          : <div className="pad form" role="status" aria-label="Memuat">{[70, 45, 60].map((w) => <div key={w} className="bone" style={{ width: `${w}%` }} />)}</div>}
        </section>
      )}

      {view === "intake" && (
        <section className="panel intake">
          <div className={`drop${over ? " over" : ""}`} {...dropTarget}>
            <svg className="stack" viewBox="0 0 104 84" aria-hidden="true" fill="none" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
              <path d="M10 26a3 3 0 0 1 3-3h24l7 8h47a3 3 0 0 1 3 3v43a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" fill="#d5e0e9" stroke="#2b6382" />
              <g className="up"><path d="M34 8h28l10 10v40H34z" fill="#fff" stroke="#2b6382" /><path d="M62 8v10h10" stroke="#2b6382" /><path d="M53 48V28m0 0-7 7m7-7 7 7" stroke="#b54a1a" strokeWidth="2.2" /></g>
              <path d="M6 46h92l-7 31a4 4 0 0 1-4 3H17a4 4 0 0 1-4-3z" fill="#e9eff4" stroke="#2b6382" />
            </svg>
            <h2>{over ? "Lepaskan untuk mengunggah" : "Tarik file, folder, atau ZIP ke sini"}</h2>
            <div className="btns">{pickers}</div>
            <p className="muted">xlsx, xls, csv, pdf, docx. Maksimal 50 MB per file.</p>
          </div>
          <div className="how">
            <h2>Contoh penamaan otomatis</h2>
            <div className="from"><DocIcon filename="a.docx" /><span>setoran_juli_2026_92.docx</span></div>
            <Icon name="down" />
            <NameLabel parts={EXAMPLE} brief />
            <FolderPath parts={EXAMPLE} />
          </div>
        </section>
      )}

      {view === "storing" && batch && (
        <section className="panel pad form" role="status">
          <h2>Menyimpan ke folder pusat, {formatNumber(finished)} dari {formatNumber(finished + batch.in_progress)}</h2>
          {progress(finished, finished + batch.in_progress)}
          <p className="muted">Halaman ini boleh ditutup. Penyimpanan tetap berjalan di server.</p>
        </section>
      )}

      {view === "done" && batch && (
        <section className="panel">
          <div className="pad"><h2>{counts.failed ? "Sebagian file gagal disimpan" : "Upload selesai"}</h2></div>
          <div className="tally">
            {(["success", "failed", "pending_classification", "duplicate", "invalid", "skipped"] as const).filter((s) => s === "success" || counts[s]).map((s) => (
              <div key={s}><b>{formatNumber(counts[s] ?? 0)}</b><Status tone={STATUS[s][0]} icon={STATUS[s][1]}>{STATUS[s][2]}</Status></div>
            ))}
          </div>
          <div className="commit still">
            <a className="btn quiet" href={`/api/uploads/${batchId}/report.csv`} download><Icon name="download" />Laporan CSV</a>
            <span className="grow" />
            {sendable + waiting > 0
              ? <><button className="btn" disabled={working} onClick={() => setDiscarding(true)}>Upload baru</button>
                <button className="btn primary" onClick={() => setReview(true)}>Periksa {formatNumber(sendable + waiting)} file tersisa</button></>
              : <><a className="btn" href="#/history">Buka Riwayat Upload</a><button className="btn primary" disabled={working} onClick={cancel}>Upload baru</button></>}
          </div>
        </section>
      )}

      {view === "edit" && batch && rows && (
        <>
          <div className={`slim${over ? " over" : ""}`} {...dropTarget}><Icon name="upload" /><span>{over ? "Lepaskan untuk menambah" : "Tarik file lain ke sini untuk menambah"}</span>{pickers}</div>
          <section className="panel">
            <div className="tools"><div className="tabs" role="group" aria-label="Saring status">
              <button className="tab" aria-pressed={!filter} onClick={() => { setFilter(""); setPage(1); }}>Semua <b>{formatNumber(batch.total)}</b></button>
              {(Object.keys(STATUS) as ItemStatus[]).filter((s) => counts[s] || filter === s).map((s) => (
                <button key={s} className="tab" aria-pressed={filter === s} onClick={() => { setFilter(s); setPage(1); setActive(null); }}>{STATUS[s][2]} <b>{formatNumber(counts[s] ?? 0)}</b></button>
              ))}
            </div></div>
            <table className="up">
              <thead><tr>
                <th className="w-check"><input type="checkbox" aria-label="Sertakan semua file" disabled={busy || !batch.total} checked={batch.total > 0 && !counts.skipped}
                  ref={(el) => { if (el) el.indeterminate = !!counts.skipped && counts.skipped < batch.total - (counts.invalid ?? 0); }}
                  onChange={() => includeAll(!!counts.skipped)} /></th>
                <th className="w-src">File asli</th><th>Nama File Upload</th><th className="w-st">Status</th><th className="w-act"><span className="sr">Aksi</span></th>
              </tr></thead>
              <tbody>
                {rows.items.map((i) => {
                  const editable = EDITABLE.includes(i.status), shown = editable && active === i.id;
                  const [tone, icon, text] = STATUS[i.status];
                  const why = i.status === "pending_classification" ? (missingParts(i).length ? `Isi ${missingParts(i).join(", ")}` : i.message) : i.status === "skipped" ? null : i.message;
                  return (
                    <Fragment key={i.id}>
                      <tr className={`row${i.status === "skipped" ? " off" : ""}${shown ? " open" : ""}`}>
                        <td><input type="checkbox" aria-label={`Sertakan ${i.original_filename}`} checked={i.status !== "skipped" && i.status !== "invalid"}
                          disabled={!canInclude(i.status) || busy} onChange={() => include([i.id], i.status === "skipped")} /></td>
                        <td><div className="filecell"><DocIcon filename={i.original_filename} /><div><Clip text={i.original_filename} /><span className="small muted">{formatSize(i.size_bytes)}</span></div></div></td>
                        <td>{i.status === "invalid" ? <span className="muted">Tidak akan disimpan</span>
                          : <>{i.proposed_filename ? <FileName name={i.proposed_filename} /> : <NameDraft parts={i} filename={i.original_filename} />}<FolderPath parts={i} /></>}</td>
                        <td><Status tone={tone} icon={icon}>{text}</Status>{why && <span className="small muted clip" title={why}>{why}</span>}</td>
                        <td className="w-act"><div className="acts">
                          {i.status === "duplicate" && <button className="btn quiet sm" disabled={busy} onClick={() => keepDuplicate(i.id)}>Tetap simpan</button>}
                          {editable && <button className="btn quiet sm" aria-expanded={shown} aria-label={`${shown ? "Tutup" : "Ubah"} ${i.original_filename}`}
                            onClick={() => setActive(shown ? null : i.id)}>{shown ? "Tutup" : "Ubah"}</button>}
                        </div></td>
                      </tr>
                      {shown && (
                        <tr className="edit"><td colSpan={5}>
                          <UploadEditor item={i} categories={categories} busy={busy} error={error} hasNext={(counts.pending_classification ?? 0) > (i.status === "pending_classification" ? 1 : 0)}
                            findWithoutNokol={withoutNokol} onClose={() => setActive(null)} onSave={(value, ids) => save(i, value, ids)} />
                        </td></tr>
                      )}
                    </Fragment>
                  );
                })}
                {!rows.items.length && <tr><td colSpan={5}><Empty icon="search" title="Tidak ada file pada tampilan ini" /></td></tr>}
              </tbody>
            </table>
            {rows.total > SIZE && <Pager page={page} size={SIZE} total={rows.total} unit="file" onPage={(p) => { setPage(p); setActive(null); }} />}
            <div className="commit">
              <p>{sendable ? <b>{formatNumber(sendable)} file siap</b> : <b>Belum ada file yang siap</b>}{waiting > 0 && <span className="muted">, {formatNumber(waiting)} masih perlu diperiksa</span>}</p>
              <button className="btn" disabled={working} onClick={() => setDiscarding(true)}>Batalkan</button>
              <button className="btn primary" disabled={working || !sendable} onClick={upload}><Icon name="upload" />Upload{sendable ? ` ${formatNumber(sendable)} file` : ""}</button>
            </div>
          </section>
        </>
      )}

      {discarding && batch && (
        <Dialog title="Batalkan upload ini?" confirmLabel="Batalkan upload" cancelLabel="Kembali" onClose={() => setDiscarding(false)} onConfirm={cancel}>
          <p>File yang belum tersimpan dibuang dari daftar. File di komputer Anda{counts.success ? " dan dokumen yang sudah tersimpan" : ""} tidak terhapus.</p>
        </Dialog>
      )}
    </>
  );
}
