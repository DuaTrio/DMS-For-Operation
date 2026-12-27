import { useCallback, useRef, useState } from "react";
import { MONTHS } from "../lib/files";
import { ALL_TIME, isoDay, Period, preset, PRESETS } from "../lib/period";
import { useDismiss } from "../lib/useDismiss";

const day = (text: string) => new Date(`${text}T00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export default function PeriodFilter({ label, value, onChange }: { label: string; value: Period; onChange: (p: Period) => void }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(new Date().getFullYear());
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [offset, setOffset] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, open, close);

  const apply = (period: Period) => { onChange(period); setOpen(false); trigger.current?.focus(); };
  const month = (m: number) => apply({
    label: `${MONTHS[m]} ${year}`, from: isoDay(new Date(year, m, 1)), to: isoDay(new Date(year, m + 1, 0)),
  });

  return (
    <div className="period field" ref={root}
      onKeyDown={(e) => { if (e.key === "Escape" && open) { setOpen(false); trigger.current?.focus(); } }}>
      <span>{label}</span>
      <button type="button" ref={trigger} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => {
          // Popover digeser agar tetap di dalam layar.
          const left = trigger.current!.getBoundingClientRect().left;
          const width = Math.min(460, window.innerWidth - 32);
          setOffset(Math.max(16 - left, Math.min(0, window.innerWidth - 16 - width - left)));
          setFrom(value.from); setTo(value.to); setOpen(!open);
        }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
        {value.label}<span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="popover" role="dialog" aria-label={label} style={{ left: offset }}>
          <ul>
            {PRESETS.map((name) => (
              <li key={name}><button type="button" aria-pressed={value.label === name} onClick={() => apply(preset(name))}>{name}</button></li>
            ))}
          </ul>
          <div className="custom">
            <div className="year">
              <button type="button" aria-label="Tahun sebelumnya" onClick={() => setYear(year - 1)}>‹</button>
              <button type="button" onClick={() => apply({ label: `Tahun ${year}`, from: `${year}-01-01`, to: `${year}-12-31` })}>Seluruh {year}</button>
              <button type="button" aria-label="Tahun berikutnya" onClick={() => setYear(year + 1)}>›</button>
            </div>
            <div className="months">
              {MONTHS.map((m, i) => (
                <button type="button" key={m} aria-label={`${m} ${year}`} aria-pressed={value.label === `${m} ${year}`}
                  onClick={() => month(i)}>{m.slice(0, 3)}</button>
              ))}
            </div>
            <div className="range">
              <label className="field">Dari<input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
              <label className="field">Sampai<input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
            </div>
            <div className="actions">
              <button type="button" onClick={() => apply(ALL_TIME)}>Hapus filter</button>
              <button type="button" className="primary" disabled={(!from && !to) || (!!from && !!to && from > to)}
                onClick={() => apply({ label: from && to ? `${day(from)} – ${day(to)}` : from ? `Sejak ${day(from)}` : `Sampai ${day(to)}`, from, to })}>Terapkan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
