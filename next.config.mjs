import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

// Pages of the old GitBook site (docs.caterpillarproject.org) whose path changed.
const movedDocs = {
  '/': '/docs',
  '/master': '/docs',
  '/policies-1': '/docs/policies',
  '/technical': '/docs/technical/basic-approach',
  '/technical/semi-analytic-models': '/docs/technical/merger-trees',
  '/usage': '/docs/data',
  '/usage/access': '/docs/data',
};
const docsHost = [{ type: 'host', value: 'docs.caterpillarproject.org' }];
const site = 'https://caterpillarproject.org';

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  async redirects() {
    return [
      // old docs domain
      ...Object.entries(movedDocs).map(([source, to]) => ({
        source,
        has: docsHost,
        destination: site + to,
        permanent: true,
      })),
      { source: '/docs/:path*', has: docsHost, destination: `${site}/docs/:path*`, permanent: true },
      { source: '/:path*', has: docsHost, destination: `${site}/docs/:path*`, permanent: true },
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
  async rewrites() {
    return [
      { source: '/docs/:path*.md', destination: '/llms.mdx/docs/:path*.md' },
      { source: '/docs/:path*.txt', destination: '/llms.mdx/docs/:path*.txt' },
    ];
  },
};

export default withMDX(config);
