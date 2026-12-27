import { KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { MONTHS } from "../lib/files";
import {
  ALL_TIME, calendarCells, describe, isoDay, maskInput, monthRange, parseInput, Period, pickDay, preset, PRESETS, toInput,
} from "../lib/period";
import { useDismiss } from "../lib/useDismiss";
import { useFloating } from "../lib/useFloating";
import Icon from "./Icon";

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const YEARS = Array.from({ length: 100 }, (_, i) => 2000 + i);

type Range = { from: string; to: string };

/** Input DD/MM/YYYY yang mengikuti pilihan kalender, dan sebaliknya. */
function DateField({ label, value, onChange }: { label: string; value: string; onChange: (iso: string) => void }) {
  const [text, setText] = useState(toInput(value));
  useEffect(() => setText(toInput(value)), [value]);
  const invalid = text.length === 10 && !parseInput(text);
  return (
    <label className="field"><span>{label}</span>
      <input className="in" inputMode="numeric" placeholder="DD/MM/YYYY" maxLength={10} value={text} aria-invalid={invalid}
        onChange={(e) => {
          const next = maskInput(e.target.value);
          setText(next);
          const iso = parseInput(next);
          if (iso || !next) onChange(iso ?? "");
        }}
        onBlur={() => setText(toInput(value))} />
      {invalid && <span className="err">Tanggal tidak ada</span>}
    </label>
  );
}

/** Pilihan baru dikirim ke tabel setelah "Terapkan". */
export default function PeriodFilter({ label, value, onChange }: { label: string; value: Period; onChange: (p: Period) => void }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"range" | "month">("range");
  const [options, setOptions] = useState(false);
  const [draft, setDraft] = useState<Range>(ALL_TIME);
  const [view, setView] = useState({ year: 2000, month: 0 });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const focusDay = useRef("");
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, open, close);
  useFloating(trigger, box, open, "right");

  const show = (iso: string) => {
    const date = iso ? new Date(`${iso}T00:00`) : new Date();
    setView({ year: date.getFullYear(), month: date.getMonth() });
  };
  const move = (step: number) => setView(({ year, month }) => {
    const date = new Date(year, month + step, 1);
    return { year: date.getFullYear(), month: date.getMonth() };
  });
  const choose = (range: Range) => { setDraft(range); if (range.from || range.to) show(range.from || range.to); };
  const dismiss = () => { setOpen(false); trigger.current?.focus(); };

  function toggle() {
    if (open) return setOpen(false);
    setDraft({ from: value.from, to: value.to });
    show(value.from || value.to);
    setTab("range");
    setOptions(false);
    setOpen(true);
  }

  function apply() {
    // Hanya tanggal mulai yang dipilih lewat kalender berarti satu hari itu saja.
    const range = { from: draft.from, to: draft.to || draft.from };
    onChange({ ...range, label: describe(range) });
    dismiss();
  }

  // Tombol panah memindahkan fokus antar tanggal, termasuk ke bulan lain.
  function onDayKey(event: KeyboardEvent, iso: string) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!step) return;
    event.preventDefault();
    const [y, m, d] = iso.split("-").map(Number);
    focusDay.current = isoDay(new Date(y, m - 1, d + step));
    show(focusDay.current);
  }
  useEffect(() => {
    if (!focusDay.current) return;
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focusDay.current}"]`)?.focus();
    focusDay.current = "";
  });

  const today = isoDay(new Date());
  const end = draft.to || draft.from;
  const cells = calendarCells(view.year, view.month);
  const tabStop = cells.find((c) => c === draft.from) ?? cells.find((c) => c === today) ?? cells.find(Boolean);
  const reversed = !!draft.from && !!draft.to && draft.from > draft.to;
  const summary = reversed ? "Tanggal selesai lebih awal dari tanggal mulai" : describe({ from: draft.from, to: end });

  return (
    <div className="period" ref={root}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        if (options) setOptions(false); else dismiss();
      }}>
      <button type="button" className="btn" ref={trigger} aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${describe(value)}`} onClick={toggle}>
        <Icon name="calendar" />{value.from || value.to ? describe(value) : label}<Icon name="down" />
      </button>
      {open && (
        <div className="pop cal" ref={box} role="dialog" aria-label={label}>
          <div className="hd">
            <div className="seg" role="tablist">
              <button type="button" className="tab" role="tab" aria-selected={tab === "range"} onClick={() => setTab("range")}>Rentang Waktu</button>
              <button type="button" className="tab" role="tab" aria-selected={tab === "month"} onClick={() => setTab("month")}>Bulan Tertentu</button>
            </div>
            <button type="button" className="btn quiet icon sm" aria-label="Pilihan cepat" title="Pilihan cepat" aria-expanded={options} onClick={() => setOptions(!options)}>
              <Icon name="sliders" />
            </button>
            {options && (
              <div className="pop menu presets">
                {PRESETS.map((name) => (
                  <button type="button" key={name} onClick={() => { choose(preset(name)); setTab("range"); setOptions(false); }}>{name}</button>
                ))}
              </div>
            )}
          </div>

          {tab === "range" ? (
            <div className="bd">
              <div>
                <div className="nv">
                  <button type="button" className="btn quiet icon sm" aria-label="Bulan sebelumnya" onClick={() => move(-1)}><Icon name="left" /></button>
                  <span>
                    <select aria-label="Bulan" value={view.month} onChange={(e) => setView({ ...view, month: Number(e.target.value) })}>
                      {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
                    </select>
                    <select aria-label="Tahun" value={view.year} onChange={(e) => setView({ ...view, year: Number(e.target.value) })}>
                      {YEARS.map((y) => <option key={y}>{y}</option>)}
                    </select>
                  </span>
                  <button type="button" className="btn quiet icon sm" aria-label="Bulan berikutnya" onClick={() => move(1)}><Icon name="right" /></button>
                </div>
                <div className="days" ref={grid}>
                  {WEEKDAYS.map((d) => <b key={d}>{d}</b>)}
                  {cells.map((iso, i) => {
                    if (!iso) return <span key={`blank-${i}`} />;
                    const edge = iso === draft.from || iso === draft.to;
                    const inside = !!draft.from && !!draft.to && iso > draft.from && iso < draft.to;
                    return (
                      <button type="button" key={iso} data-day={iso} tabIndex={iso === tabStop ? 0 : -1} aria-pressed={edge || inside}
                        aria-label={describe({ from: iso, to: iso }).split(" – ")[0]}
                        className={[edge && "edge", inside && "inside", iso === today && "today"].filter(Boolean).join(" ") || undefined}
                        onClick={() => setDraft(pickDay(draft, iso))} onKeyDown={(e) => onDayKey(e, iso)}>
                        {Number(iso.slice(8))}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="dates">
                <DateField label="Tanggal Mulai" value={draft.from} onChange={(from) => choose({ ...draft, from })} />
                <DateField label="Tanggal Selesai" value={draft.to} onChange={(to) => { setDraft({ ...draft, to }); if (to) show(to); }} />
              </div>
            </div>
          ) : (
            <div className="by-month">
              <div className="nv">
                <button type="button" className="btn quiet icon sm" aria-label="Tahun sebelumnya" onClick={() => move(-12)}><Icon name="left" /></button>
                <select aria-label="Tahun" value={view.year} onChange={(e) => setView({ ...view, year: Number(e.target.value) })}>
                  {YEARS.map((y) => <option key={y}>{y}</option>)}
                </select>
                <button type="button" className="btn quiet icon sm" aria-label="Tahun berikutnya" onClick={() => move(12)}><Icon name="right" /></button>
              </div>
              <div className="months">
                {MONTHS.map((m, i) => {
                  const range = monthRange(view.year, i);
                  return (
                    <button type="button" className="btn" key={m} aria-pressed={draft.from === range.from && draft.to === range.to}
                      onClick={() => choose(range)}>{m}</button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="ft">
            <b role="status" className={reversed ? "err" : undefined}>{summary}</b>
            <button type="button" className="btn" onClick={dismiss}>Batal</button>
            <button type="button" className="btn primary" disabled={reversed} onClick={apply}>Terapkan</button>
          </div>
        </div>
      )}
    </div>
  );
}
