export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, options: { method?: string; json?: unknown; form?: FormData } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? (options.json !== undefined || options.form ? "POST" : "GET"),
      headers: options.json !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: options.json !== undefined ? JSON.stringify(options.json) : options.form,
    });
  } catch {
    throw new ApiError(0, "Server tidak bisa dihubungi. Periksa koneksi lalu coba lagi.");
  }
  if (!response.ok) {
    // 502–504 berasal dari proxy: backend mati atau tidak menjawab.
    let message = response.status >= 502 && response.status <= 504
      ? "Backend tidak menjawab. Pastikan server backend sedang berjalan, lalu coba lagi."
      : `Permintaan gagal (${response.status})`;
    try {
      const { detail } = await response.json();
      if (typeof detail === "string") message = detail;
      else if (Array.isArray(detail)) message = detail.map((d) => `${d.loc?.at(-1)}: ${d.msg}`).join("; ");
    } catch { /* respons bukan JSON */ }
    if (response.status === 401 && path !== "/auth/login") window.dispatchEvent(new Event("dms:unauthorized"));
    throw new ApiError(response.status, message);
  }
  return response.json() as Promise<T>;
}

export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
