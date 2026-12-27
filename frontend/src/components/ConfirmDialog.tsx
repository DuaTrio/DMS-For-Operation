import { ReactNode, useEffect, useRef, useState } from "react";

/** Dialog bawaan browser. `delay` menahan tombol konfirmasi beberapa detik untuk aksi yang tidak bisa dibatalkan. */
export default function Dialog({ title, children, confirmLabel, cancelLabel = "Batal", delay = 0, onConfirm, onClose }: {
  title: string; children: ReactNode; confirmLabel?: string; cancelLabel?: string; delay?: number; onConfirm?: () => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [wait, setWait] = useState(delay);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}>
      <div className="dh"><h2>{title}</h2></div>
      <div className="db">{children}</div>
      <div className="df">
        <button type="button" className="btn" onClick={onClose} autoFocus>{confirmLabel ? cancelLabel : "Tutup"}</button>
        {confirmLabel && (
          <button type="button" className="btn danger" disabled={wait > 0} onClick={() => { onConfirm?.(); onClose(); }}>
            {wait > 0 ? `${confirmLabel} (${wait})` : confirmLabel}
          </button>
        )}
      </div>
    </dialog>
  );
}
