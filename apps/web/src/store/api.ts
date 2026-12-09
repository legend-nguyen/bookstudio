// fetch wrapper for /api: JSON in/out, `{ error: { code, message } }` → ApiError. A network failure stays a TypeError (= offline).
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly body?: unknown) { super(message); }
}

/** Response bodies are trusted as typed (our own server); docs still go through parseDoc before the engine sees them. */
export async function api<T>(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  const { body } = init, form = body instanceof FormData;
  const res = await fetch(path, {
    method: init.method, credentials: 'same-origin',
    headers: { ...(body !== undefined && !form ? { 'content-type': 'application/json' } : {}), ...init.headers },
    body: form ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  const data: unknown = res.status === 204 ? undefined : await res.json().catch(() => undefined);
  if (!res.ok) {
    const e = (data as { error?: { code?: string; message?: string } } | undefined)?.error;
    throw new ApiError(res.status, e?.code ?? 'http_' + res.status, e?.message ?? 'Lỗi máy chủ.', data);
  }
  return data as T;
}
