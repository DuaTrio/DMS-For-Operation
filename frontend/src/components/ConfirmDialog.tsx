import { ReactNode, useEffect, useRef, useState } from "react";

/** Dialog bawaan browser. `delay` menahan tombol konfirmasi beberapa detik untuk aksi yang tidak bisa dibatalkan. */
export default function Dialog({ title, children, confirmLabel, delay = 0, onConfirm, onClose }: {
  title: string; children: ReactNode; confirmLabel?: string; delay?: number; onConfirm?: () => void; onClose: () => void;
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
      <h3>{title}</h3>
      {children}
      <div className="foot">
        <button type="button" onClick={onClose} autoFocus>{confirmLabel ? "Batal" : "Tutup"}</button>
        {confirmLabel && (
          <button type="button" className="danger" disabled={wait > 0} onClick={() => { onConfirm?.(); onClose(); }}>
            {wait > 0 ? `${confirmLabel} (${wait})` : confirmLabel}
          </button>
        )}
      </div>
    </dialog>
  );
}
