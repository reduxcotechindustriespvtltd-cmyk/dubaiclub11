export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
export const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:4000';

/**
 * Artwork an operator uploaded is served by the API, not by this site. A stored path
 * like `/uploads/x.png` therefore has to be resolved against the API's origin — against
 * this one it would simply 404.
 */
export function assetUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (!url.startsWith('/')) return url;
  return `${API_URL.replace(/\/api\/?$/, '')}${url}`;
}
