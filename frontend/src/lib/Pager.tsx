import { Fragment } from "react";
import Icon from "../components/Icon";
import { formatNumber } from "./format";

export default function Pager({ page, size, total, unit, onPage }: {
  page: number; size: number; total: number; unit: string; onPage: (p: number) => void;
}) {
  const last = Math.max(1, Math.ceil(total / size));
  const numbers = [...new Set([1, page - 1, page, page + 1, last])].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
  return (
    <nav className="pager" aria-label="Halaman">
      <span className="muted" role="status">
        {total ? `${formatNumber((page - 1) * size + 1)}–${formatNumber(Math.min(total, page * size))} dari ${formatNumber(total)}` : "0"} {unit}
      </span>
      {last > 1 && (
        <>
          <button className="btn sm icon" aria-label="Halaman sebelumnya" disabled={page <= 1} onClick={() => onPage(page - 1)}><Icon name="left" /></button>
          {numbers.map((n, i) => (
            <Fragment key={n}>
              {i > 0 && n - numbers[i - 1] > 1 && <span className="pg">…</span>}
              <button className="btn sm pg" aria-label={`Halaman ${n}`} aria-current={n === page ? "page" : undefined} onClick={() => onPage(n)}>{formatNumber(n)}</button>
            </Fragment>
          ))}
          <button className="btn sm icon" aria-label="Halaman berikutnya" disabled={page >= last} onClick={() => onPage(page + 1)}><Icon name="right" /></button>
        </>
      )}
    </nav>
  );
}
