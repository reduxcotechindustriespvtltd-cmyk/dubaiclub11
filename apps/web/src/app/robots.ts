import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

/**
 * What crawlers may read.
 *
 * Everything public is open. The screens behind a sign-in are closed — not to hide
 * them, but because a crawler reaching them gets a sign-in prompt, and a search result
 * that lands on somebody else's empty wallet is worse than no result at all.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/wallet/', '/profile/', '/notifications/', '/api/'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
