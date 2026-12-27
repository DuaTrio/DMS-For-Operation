import { KeyboardEvent, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { api, errorText } from "../api";
import { useDismiss } from "../lib/useDismiss";
import type { Nokol, Paged } from "../types";

function Highlight({ text, term }: { text: string; term: string }) {
  const at = term ? text.toUpperCase().indexOf(term.toUpperCase()) : -1;
  if (at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<mark>{text.slice(at, at + term.length)}</mark>{text.slice(at + term.length)}</>;
}

export default function NokolAutocomplete({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Nokol[]>([]);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState<"loading" | "done" | string>("loading");
  const [active, setActive] = useState(-1);
  const [offset, setOffset] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const term = value.trim();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, open, close);

  // Daftar digeser ke kiri bila akan keluar dari tepi layar.
  useLayoutEffect(() => {
    if (!open || !root.current) return;
    const box = root.current.getBoundingClientRect();
    const width = Math.max(box.width, 300);
    setOffset(Math.max(16 - box.left, Math.min(0, document.documentElement.clientWidth - 16 - width - box.left)));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let stale = false; // jawaban untuk ketikan lama diabaikan
    setState("loading");
    const timer = setTimeout(() => {
      api<Paged<Nokol>>(`/master/nokol?q=${encodeURIComponent(term)}&size=20`)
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
    <div className="nokol" ref={root}>
      <label className="field">{label}
        <input role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" autoComplete="off"
          aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
          placeholder="NOKOL atau perusahaan" value={value} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onChange={(e) => { onChange(e.target.value); setOpen(true); }} onKeyDown={onKey} />
      </label>
      {open && (
        <div className="nokol-list" style={{ left: offset }}>
          {!ready && <div className="note" role="status">{state === "loading" ? "Mencari…" : state}</div>}
          {ready && !items.length && <div className="note" role="status">Tidak ada NOKOL yang cocok</div>}
          <ul id={id} role="listbox" aria-label="Daftar NOKOL" ref={list} hidden={!ready || !items.length}>
            {items.map((n, i) => (
              <li key={n.nokol} id={`${id}-${i}`} role="option" aria-selected={i === active} data-chosen={n.nokol === term || undefined}
                onPointerDown={(e) => e.preventDefault()} onClick={() => pick(n)} onPointerEnter={() => setActive(i)}>
                <span className="number"><Highlight text={n.nokol} term={term} /></span>
                <span className="company"><Highlight text={n.company_name} term={term} /></span>
              </li>
            ))}
          </ul>
          {ready && total > items.length && <div className="note">{items.length} dari {total}. Ketik lebih banyak untuk mempersempit.</div>}
        </div>
      )}
    </div>
  );
}
