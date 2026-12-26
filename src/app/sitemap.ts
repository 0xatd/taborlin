import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://taborlin.co';

  return [
    { url: `${baseUrl}/bookshelf`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/maps`, changeFrequency: 'weekly', priority: 0.4 },
    { url: `${baseUrl}/maps/wind`, changeFrequency: 'weekly', priority: 0.3 },
    { url: `${baseUrl}/maps/us-grid`, changeFrequency: 'weekly', priority: 0.3 },
    { url: `${baseUrl}/maps/us-grid/pge`, changeFrequency: 'weekly', priority: 0.25 },
    { url: `${baseUrl}/maps/us-grid/pge/business-case`, changeFrequency: 'weekly', priority: 0.2 },
    { url: `${baseUrl}/soshi`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/blueprint`, changeFrequency: 'monthly', priority: 0.4 },
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
  ];
}
