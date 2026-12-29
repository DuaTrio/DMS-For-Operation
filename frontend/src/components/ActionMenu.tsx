import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import { useDismiss } from "../lib/useDismiss";
import { useFloating } from "../lib/useFloating";
import Icon, { IconName } from "./Icon";

export interface Action { label: string; icon: IconName; run: () => void; danger?: boolean; disabled?: string | false }

/** Menu tindakan. `disabled` berisi alasan yang tampil sebagai tooltip. */
export default function ActionMenu({ label, actions, trigger, className = "btn quiet icon sm", align = "right" }: {
  label: string; actions: Action[]; trigger?: ReactNode; className?: string; align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useDismiss(root, open, close);
  useFloating(button, menu, open, align);
  useEffect(() => { if (open) menu.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true }); }, [open]);

  function onKey(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === "Escape" || event.key === "Tab") { event.preventDefault(); close(); button.current?.focus(); }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = [...menu.current!.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const step = event.key === "ArrowDown" ? 1 : -1;
    items[(items.indexOf(document.activeElement as HTMLButtonElement) + step + items.length) % items.length]?.focus();
  }

  return (
    <div className="menu-root" ref={root} onKeyDown={onKey}>
      <button type="button" ref={button} className={className} aria-haspopup="menu" aria-expanded={open} aria-label={label}
        onClick={() => setOpen(!open)}>{trigger ?? <Icon name="dots" />}</button>
      {open && (
        <div className="pop menu" role="menu" ref={menu}>
          {actions.map((a) => (
            <button type="button" role="menuitem" key={a.label} disabled={!!a.disabled} title={a.disabled || undefined}
              className={a.danger ? "danger" : undefined}
              onClick={() => { close(); button.current?.focus(); a.run(); }}><Icon name={a.icon} />{a.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}
