import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  // PostHog's addresses end with a slash; the redirect below keeps the usual behaviour elsewhere
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [
      { source: '/:path((?!relay/).+)/', destination: '/:path', permanent: true },
      // hidden while the data is by request only
      { source: '/docs/usage/access', destination: '/docs/data', permanent: false },
      // old Hugo site
      { source: '/authors/:path*', destination: '/#people', permanent: true },
      {
        source: '/:section(categories|post|publication|publication_types|talk|tags)/:path*',
        destination: '/',
        permanent: true,
      },
    ];
  },
  async headers() {
    const cache = [
      { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
    ];
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      // Kept for a day by browsers: give a file a new name when its format changes.
      { source: '/data/:path*', headers: cache },
      { source: '/img/:path*', headers: cache },
    ];
  },
  async rewrites() {
    return [
      // visit counts, see lib/analytics.ts
      { source: '/relay/static/:path*', destination: 'https://us-assets.i.posthog.com/static/:path*' },
      { source: '/relay/array/:path*', destination: 'https://us-assets.i.posthog.com/array/:path*' },
      { source: '/relay/:path*', destination: 'https://us.i.posthog.com/:path*' },
      { source: '/docs.md', destination: '/llms.mdx/docs.md' },
      { source: '/docs/:path*.md', destination: '/llms.mdx/docs/:path*.md' },
      { source: '/docs/:path*.txt', destination: '/llms.mdx/docs/:path*.txt' },
    ];
  },
};

export default withMDX(config);
