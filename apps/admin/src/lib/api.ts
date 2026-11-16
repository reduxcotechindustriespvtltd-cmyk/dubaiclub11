'use client';

export const ADMIN_API =
  process.env.NEXT_PUBLIC_ADMIN_API_URL ?? 'http://localhost:4000/api';

const TOKEN_KEY = 'gz-admin-token';

/**
 * The admin token is kept in sessionStorage, not localStorage: closing the tab ends the
 * session. Admin sessions are short (8 hours server-side) and this is a back office, so
 * surviving a browser restart is not worth the extra exposure.
 */
export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

export class AdminApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function adminApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${ADMIN_API}${path}`, { ...init, headers });

  if (response.status === 401) {
    setToken(null);
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
    throw new AdminApiError(401, 'Session expired');
  }

  const text = await response.text();
  const body: unknown = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const message = (body as { message?: string | string[] })?.message ?? 'Request failed';
    throw new AdminApiError(response.status, Array.isArray(message) ? message.join(', ') : message);
  }

  return body as T;
}

export function downloadReport(report: string, from?: string, to?: string): void {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  // Reports stream from a guarded endpoint, so the token has to travel on the request;
  // fetch it and hand the browser a blob rather than a bare link.
  void fetch(`${ADMIN_API}/admin/reports/${report}.csv?${params}`, {
    headers: { Authorization: `Bearer ${getToken() ?? ''}` },
  })
    .then((response) => response.blob())
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${report}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    });
}
