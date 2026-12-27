import { ReactNode } from "react";
import Icon, { IconName } from "./Icon";

export type Tone = "ok" | "warn" | "bad" | "idle";

/** Status selalu ikon dan tulisan, tidak hanya warna. */
export function Status({ tone, icon, children }: { tone: Tone; icon: IconName; children: ReactNode }) {
  return <span className={`st ${tone}`}><Icon name={icon} />{children}</span>;
}

export function Note({ tone, icon, children }: { tone: "bad" | "warn" | "info" | "ok"; icon: IconName; children: ReactNode }) {
  return <div className={`note ${tone}`} role={tone === "bad" ? "alert" : undefined}><Icon name={icon} /><div>{children}</div></div>;
}

/** Teks satu baris; teks lengkap muncul saat ditunjuk. */
export const Clip = ({ text, title = text }: { text: string; title?: string }) => <span className="clip" title={title}>{text}</span>;

export function Empty({ icon, title, children, action }: { icon: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="void"><Icon name={icon} /><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>;
}

/** Isi tabel saat belum ada data: kerangka ketika memuat, atau tawaran mencoba lagi ketika gagal. */
export function TableState({ cols, failed, onRetry }: { cols: number; failed: boolean; onRetry: () => void }) {
  if (failed) {
    return (
      <tr><td colSpan={cols}>
        <Empty icon="alert" title="Data gagal dimuat" action={<button className="btn" onClick={onRetry}>Coba lagi</button>} />
      </td></tr>
    );
  }
  return (
    <>
      {Array.from({ length: 8 }, (_, r) => (
        <tr key={r} aria-hidden="true">
          {Array.from({ length: cols }, (_, c) => <td key={c}><div className="bone" style={{ width: `${c ? 50 + ((r * 13 + c * 29) % 40) : 80}%` }} /></td>)}
        </tr>
      ))}
    </>
  );
}

const FILE_COLORS: Record<string, string> = { pdf: "#a5382f", xlsx: "#1f6e43", xls: "#1f6e43", csv: "#4b6b57", docx: "#2a5a8c" };

export function DocIcon({ filename }: { filename: string }) {
  const ext = extension(filename);
  return (
    <span className="doc" aria-hidden="true">
      <svg viewBox="0 0 28 34">
        <path d="M3 1h15l8 8v23a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1z" fill="#fff" stroke="#b9c5c9" />
        <path d="M18 1v8h8" fill="#ebeff0" stroke="#b9c5c9" />
        <path d="M2 18h24v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z" fill={FILE_COLORS[ext] ?? "#5d6f75"} />
      </svg>
      <span>{ext.toUpperCase().slice(0, 4)}</span>
    </span>
  );
}

export const extension = (filename: string) => (filename.includes(".") ? filename.split(".").pop()!.toLowerCase() : "");

/** Nama file satu baris: ekstensi lebih tenang daripada namanya. */
export function FileName({ name }: { name: string }) {
  const ext = extension(name);
  return <span className="fn clip" title={name}>{ext ? name.slice(0, -ext.length - 1) : name}{ext && <span className="ext">.{name.slice(-ext.length)}</span>}</span>;
}

export function Highlight({ text, term }: { text: string; term: string }) {
  const at = term ? text.toUpperCase().indexOf(term.toUpperCase()) : -1;
  if (at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<mark>{text.slice(at, at + term.length)}</mark>{text.slice(at + term.length)}</>;
}
