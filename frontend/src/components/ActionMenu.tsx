import { KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDismiss } from "../lib/useDismiss";

export interface Action { label: string; run: () => void; danger?: boolean; disabled?: boolean }

/** Tombol titik tiga. Menu diposisikan terhadap layar agar tidak terpotong oleh tabel. */
export default function ActionMenu({ label, actions }: { label: string; actions: Action[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useDismiss(root, open, close);

  useLayoutEffect(() => {
    if (!open || !menu.current || !trigger.current) return;
    const at = trigger.current.getBoundingClientRect();
    const box = menu.current;
    box.style.left = `${Math.max(8, at.right - box.offsetWidth)}px`;
    box.style.top = `${at.bottom + box.offsetHeight + 8 > window.innerHeight ? at.top - box.offsetHeight - 4 : at.bottom + 4}px`;
    box.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => { window.removeEventListener("resize", close); window.removeEventListener("scroll", close, true); };
  }, [open]);

  function onKey(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === "Escape" || event.key === "Tab") { event.preventDefault(); close(); trigger.current?.focus(); }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = [...menu.current!.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const step = event.key === "ArrowDown" ? 1 : -1;
    items[(items.indexOf(document.activeElement as HTMLButtonElement) + step + items.length) % items.length]?.focus();
  }

  return (
    <div ref={root} onKeyDown={onKey}>
      <button type="button" ref={trigger} className="dots" aria-haspopup="menu" aria-expanded={open} aria-label={label}
        onClick={() => setOpen(!open)}>⋮</button>
      {open && (
        <div className="menu" role="menu" ref={menu}>
          {actions.map((a) => (
            <button type="button" role="menuitem" key={a.label} disabled={a.disabled} className={a.danger ? "warn" : undefined}
              title={a.disabled ? "Tidak bisa untuk akun sendiri" : undefined}
              onClick={() => { close(); trigger.current?.focus(); a.run(); }}>{a.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}
