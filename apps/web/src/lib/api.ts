import { API_URL } from './config';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let accessToken: string | null = null;
let refreshing: Promise<string | null> | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

/**
 * Fetch wrapper that attaches the access token and, on a 401, tries the refresh cookie
 * exactly once before giving up. Concurrent callers share one refresh attempt.
 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await send(path, init);

  if (response.status === 401 && !path.startsWith('/auth/')) {
    const token = await refreshOnce();
    if (token) return unwrap<T>(await send(path, init));
  }

  return unwrap<T>(response);
}

function send(path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

  return fetch(`${API_URL}${path}`, { ...init, headers, credentials: 'include' });
}

async function unwrap<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;

  const text = await response.text();
  const body: unknown = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const message =
      (body as { message?: string | string[] })?.message ?? 'Something went wrong';
    throw new ApiError(
      response.status,
      Array.isArray(message) ? (message[0] as string) : message,
      body,
    );
  }

  return body as T;
}

async function refreshOnce(): Promise<string | null> {
  refreshing ??= (async () => {
    try {
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!response.ok) return null;
      const body = (await response.json()) as { accessToken: string };
      accessToken = body.accessToken;
      return body.accessToken;
    } catch {
      return null;
    } finally {
      // Allow a later 401 to trigger a fresh attempt.
      setTimeout(() => {
        refreshing = null;
      }, 0);
    }
  })();

  return refreshing;
}
