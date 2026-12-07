import type { MetadataRoute } from 'next';
import { PUBLIC_ROUTES, SITE_URL } from '@/lib/seo';

/**
 * Every public URL, so a crawler finds the game screens without having to execute the
 * lobby's JavaScript to discover the links on it.
 *
 * No lastModified: a date that is really "whenever this built" teaches a crawler
 * nothing and, repeated daily, teaches it to ignore the field.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_ROUTES.map((route) => ({
    url: `${SITE_URL}${route === '/' ? '' : route}`,
    changeFrequency: route === '/' ? 'daily' : 'weekly',
    priority: route === '/' ? 1 : 0.7,
  }));
}
