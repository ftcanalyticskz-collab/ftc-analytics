import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/site';

/**
 * Crawling rules.
 *
 * There were none, which is how a site ends up unfindable: a search engine
 * that arrives at a bare domain with no robots file and no sitemap has one
 * page to go on. The API routes are excluded because they return JSON that
 * belongs to FTC, not pages anyone should land on from a search.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/'] }],
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
