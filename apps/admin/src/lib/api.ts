'use client';

export const ADMIN_API =
  process.env.NEXT_PUBLIC_ADMIN_API_URL ?? 'http://localhost:4000/api';

/**
 * Artwork is stored as a path like `/uploads/x.png`, never as an absolute URL. The API
 * answers on a different origin on a laptop, on staging and in production, and an origin
 * written into a row follows that row into all three — a banner uploaded here would then
 * point every player's browser at the uploader's own machine. Resolve it only for display.
 */
export function assetUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (!url.startsWith('/')) return url;
  return `${ADMIN_API.replace(/\/api\/?$/, '')}${url}`;
}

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

  const text = await response.text();
  const body: unknown = text ? JSON.parse(text) : null;

  // A 401 from signing in means the credentials or the code were wrong, and the server
  // says which. A 401 from anywhere else means the session has gone, and the only useful
  // response is to send them back to sign in. Treating the two the same reported "Session
  // expired" for a mistyped authenticator code, which sends an operator looking at the
  // wrong thing entirely.
  if (response.status === 401 && !path.startsWith('/admin/auth/')) {
    setToken(null);
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
    throw new AdminApiError(401, 'Session expired');
  }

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
