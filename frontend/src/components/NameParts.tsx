import { useEffect, useState } from "react";
import { api } from "../api";
import { MONTHS } from "../lib/files";
import type { Nokol, Paged } from "../types";
import Icon from "./Icon";
import { extension } from "./ui";

export interface Parts { category?: string | null; nokol?: string | null; month?: number | null; year?: number | null; company?: string | null; label?: string | null }

const period = (p: Parts) => (p.month && p.year ? `${MONTHS[p.month - 1]} ${p.year}` : "");

/** Yang masih harus diisi sebelum nama bisa disusun. */
export const missingParts = (p: Parts) =>
  [!p.category && "Jenis", !period(p) && "Periode", !(p.nokol && p.company) && "NOKOL"].filter((x): x is string => !!x);

/** Label arsip: nama file dibuka per bagian; bagian yang kurang terlihat. */
export function NameLabel({ parts: p, brief }: { parts: Parts; brief?: boolean }) {
  const cells: [string, string, string][] = [
    ["Jenis", p.category ?? "", "belum diisi"], ["NOKOL", p.nokol ?? "", "belum diisi"], ["Periode", period(p), "belum diisi"],
    ["Perusahaan", p.company ?? "", p.nokol ? "NOKOL belum terdaftar" : "ikut NOKOL"],
  ];
  return (
    <dl className="label">
      {cells.map(([name, value, blank]) => <div key={name} className={value ? undefined : "miss"}><dt>{name}</dt><dd>{value || blank}</dd></div>)}
      {!brief && <div className={p.label ? undefined : "none"}><dt>Keterangan</dt><dd>{p.label || "–"}</dd></div>}
    </dl>
  );
}

/** Nama sementara untuk file yang belum lengkap: bagian yang kurang tampil sebagai celah. */
export function NameDraft({ parts: p, filename }: { parts: Parts; filename: string }) {
  const segments: [string, string][] = [["Jenis", p.category ?? ""], ["NOKOL", p.company ? p.nokol ?? "" : ""], ["Periode", period(p)]];
  if (p.company) segments.push(["Perusahaan", p.company]);
  return (
    <span className="fn clip">
      {segments.map(([name, value], i) => <span key={name}>{i > 0 && <i>_</i>}{value || <span className="slot">{name}?</span>}</span>)}
      <span className="ext">.{extension(filename)}</span>
    </span>
  );
}

export const FolderPath = ({ parts: p }: { parts: Parts }) => (
  <span className="path"><Icon name="folder" /><span className="clip">{p.category || "Jenis"} / {p.year || "Tahun"} / {p.nokol || "NOKOL"}</span></span>
);

/** Nama perusahaan pemilik NOKOL yang diketik; "" bila belum terdaftar. */
export function useCompany(nokol: string): string {
  const [found, setFound] = useState({ nokol: "", company: "" });
  const term = nokol.trim();
  useEffect(() => {
    if (!/^\d+$/.test(term)) return;
    let stale = false;
    const timer = setTimeout(() => {
      api<Paged<Nokol>>(`/master/nokol?q=${term}&size=1`) // yang persis sama selalu di urutan pertama
        .then(({ items: [first] }) => { if (!stale) setFound({ nokol: term, company: first?.nokol === term ? first.company_name : "" }); })
        .catch(() => undefined);
    }, 150);
    return () => { stale = true; clearTimeout(timer); };
  }, [term]);
  return found.nokol === term ? found.company : "";
}
