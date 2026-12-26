export default function Pager({ page, size, total, onPage }: { page: number; size: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  return (
    <div className="row" style={{ marginTop: 10 }}>
      <button disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Sebelumnya</button>
      <span>Halaman {page} dari {pages}</span>
      <button disabled={page >= pages} onClick={() => onPage(page + 1)}>Berikutnya ›</button>
    </div>
  );
}
