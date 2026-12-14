import type { MetadataRoute } from 'next';
import { getAllCategoryKeys, getAllRouteSlugs, getStopsSummary } from '@/lib/api';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const staticPaths = ['', '/plan', '/routes', '/map', '/areas', '/fares', '/about', '/contact', '/privacy', '/disclaimer'];

  const entries: MetadataRoute.Sitemap = [];

  for (const p of staticPaths) {
    entries.push({
      url: `${siteUrl}${p}`,
      alternates: {
        languages: {
          en: `${siteUrl}${p}`,
          ur: `${siteUrl}/ur${p}`
        }
      }
    });
  }

  try {
    const [routeSlugs, catKeys, stopsRes] = await Promise.all([
      getAllRouteSlugs(),
      getAllCategoryKeys(),
      getStopsSummary('en')
    ]);

    for (const slug of routeSlugs) {
      entries.push({
        url: `${siteUrl}/routes/${slug}`,
        alternates: {
          languages: {
            en: `${siteUrl}/routes/${slug}`,
            ur: `${siteUrl}/ur/routes/${slug}`
          }
        }
      });
    }

    for (const key of catKeys) {
      entries.push({
        url: `${siteUrl}/categories/${key}`,
        alternates: {
          languages: {
            en: `${siteUrl}/categories/${key}`,
            ur: `${siteUrl}/ur/categories/${key}`
          }
        }
      });
    }

    for (const stop of stopsRes?.stops ?? []) {
      entries.push({
        url: `${siteUrl}/areas/${stop.slug}`,
        alternates: {
          languages: {
            en: `${siteUrl}/areas/${stop.slug}`,
            ur: `${siteUrl}/ur/areas/${stop.slug}`
          }
        }
      });
    }
  } catch {
    // Graceful fallback: return static pages if API is down at build time
  }

  return entries;
}
