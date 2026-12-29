import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/shared';
import { source } from '@/lib/source';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: siteUrl }, { url: `${siteUrl}/method` }, { url: `${siteUrl}/results` }, { url: `${siteUrl}/citations` }, { url: `${siteUrl}/contact` }, ...source.getPages().map((page) => ({ url: siteUrl + page.url }))];
}
