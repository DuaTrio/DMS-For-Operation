import { useEffect, useRef } from "react";
import { MONTHS } from "../lib/files";
import { formatStamp } from "../lib/format";
import type { DocumentRow } from "../types";
import Icon from "./Icon";
import { DocIcon } from "./ui";

/** Keterangan satu dokumen. Semua isinya berasal dari baris yang dipilih. */
export default function DetailDialog({ document: doc, onClose }: { document: DocumentRow; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const close = () => ref.current?.close(); // close() mengembalikan fokus ke tombol Aksi

  return (
    <dialog ref={ref} className="wide detail" onClose={onClose} aria-labelledby="detail-title">
      <div className="dh bar">
        <Icon name="file" /><h2 id="detail-title">Detail Dokumen</h2>
        <button type="button" className="btn quiet icon sm" aria-label="Tutup detail" title="Tutup" onClick={close}><Icon name="x" /></button>
      </div>
      <div className="db">
        <section aria-label="Identitas Dokumen">
          <h3>Identitas Dokumen</h3>
          <div className="ident">
            <div className="name"><DocIcon filename={doc.filename} /><span>{doc.filename}</span></div>
            <div className="meta">
              <span className="tag t">{doc.category}</span>
              <span><Icon name="calendar" />{MONTHS[doc.month - 1]} {doc.year}</span>
            </div>
          </div>
        </section>
        <section aria-label="Informasi Pengelolaan">
          <h3>Informasi Pengelolaan</h3>
          <dl className="facts">
            <div className="full"><dt><Icon name="building" />NOKOL</dt><dd>{doc.nokol}<small>{doc.company}</small></dd></div>
            <div><dt><Icon name="history" />Waktu Upload</dt><dd>{formatStamp(doc.uploaded_at)}</dd></div>
            <div><dt><Icon name="role" />NPP Petugas</dt><dd>{doc.uploaded_by_npp ?? "Belum tersedia"}<small>{doc.uploaded_by}</small></dd></div>
          </dl>
        </section>
      </div>
      <div className="df"><button type="button" className="btn" autoFocus onClick={close}>Tutup</button></div>
    </dialog>
  );
}
