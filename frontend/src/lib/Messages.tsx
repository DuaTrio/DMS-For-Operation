export default function Messages({ error, notice }: { error: string; notice: string }) {
  return (
    <>
      {error && <div className="alert error" role="alert">{error}</div>}
      {notice && <div className="alert info" role="status">{notice}</div>}
    </>
  );
}
