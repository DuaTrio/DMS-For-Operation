import { KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { api, errorText } from "../api";
import { useDismiss } from "../lib/useDismiss";
import { useFloating } from "../lib/useFloating";
import type { Nokol, Paged } from "../types";
import { Highlight } from "./ui";

/** `compact` menyembunyikan label untuk dipakai di baris filter. */
export default function NokolAutocomplete({ label, value, onChange, compact }: {
  label: string; value: string; onChange: (text: string) => void; compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Nokol[]>([]);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState<"loading" | "done" | string>("loading");
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const term = value.trim();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, open, close);

  useFloating(input, box, open);

  useEffect(() => {
    if (!open) return;
    let stale = false; // jawaban untuk ketikan lama diabaikan
    setState("loading");
    const timer = setTimeout(() => {
      api<Paged<Nokol>>(`/master/nokol?q=${encodeURIComponent(term)}&size=20${compact ? "" : "&active_only=true"}`)
        .then((r) => { if (!stale) { setItems(r.items); setTotal(r.total); setActive(-1); setState("done"); } })
        .catch((e) => { if (!stale) { setItems([]); setState(errorText(e)); } });
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [term, open]);

  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [active]);

  const pick = (n: Nokol) => { onChange(n.nokol); setOpen(false); };
  const ready = state === "done";

  function onKey(event: KeyboardEvent) {
    if (event.key === "Escape") {
      if (open) event.preventDefault(); // di dalam dialog, Escape pertama hanya menutup daftar
      return setOpen(false);
    }
    if (event.key === "Tab") return setOpen(false);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return setOpen(true);
      if (!ready || !items.length) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((a) => (a < 0 && step < 0 ? items.length - 1 : (a + step + items.length) % items.length));
    } else if (event.key === "Enter" && open && ready && active >= 0) {
      event.preventDefault();
      pick(items[active]);
    }
  }

  return (
    <div className="combobox" ref={root}>
      <label className="field">{!compact && <span>{label}</span>}
        <input ref={input} className="in" data-part="NOKOL" role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" autoComplete="off"
          aria-label={compact ? label : undefined} aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
          placeholder={compact ? label : "Nomor atau perusahaan"} value={value} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onChange={(e) => { onChange(e.target.value); setOpen(true); }} onKeyDown={onKey} />
      </label>
      {open && (
        <div className="pop combo" ref={box}>
          {!ready && <p role="status">{state === "loading" ? "Mencari…" : state}</p>}
          {ready && !items.length && <p role="status">{compact ? "NOKOL tidak ditemukan" : "NOKOL tidak ditemukan. Tambahkan dulu di Management Nokol."}</p>}
          <ul id={id} role="listbox" aria-label="Daftar NOKOL" ref={list} hidden={!ready || !items.length}>
            {items.map((n, i) => (
              <li key={n.nokol} id={`${id}-${i}`} role="option" aria-selected={i === active} data-chosen={n.nokol === term || undefined}
                onPointerDown={(e) => e.preventDefault()} onClick={() => pick(n)} onPointerEnter={() => setActive(i)}>
                <span className="num"><Highlight text={n.nokol} term={term} /></span>
                <span className="clip" title={n.company_name}><Highlight text={n.company_name} term={term} /></span>
              </li>
            ))}
          </ul>
          {ready && total > items.length && <p>{items.length} dari {total}</p>}
        </div>
      )}
    </div>
  );
}
