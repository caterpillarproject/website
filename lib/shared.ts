import { createGetUrl } from 'fumadocs-core/source';

export const appName = 'Caterpillar Project';
export const siteUrl = 'https://caterpillarproject.org';
export const siteDescription =
  'A large suite of dark matter only cosmological simulations of Milky Way-sized galaxies.';
export const paperUrl = 'https://doi.org/10.3847/0004-637X/818/1/10';
export const slackUrl = 'https://caterpillarproject.slack.com';
export const docsRoute = '/docs';
export const docsImageRoute = '/og/docs';

export const gitConfig = {
  user: 'caterpillarproject',
  repo: 'website',
  branch: 'master',
};

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, 'image.png'];

  return { segments, url: getImageUrl(segments, page.locale) };
}
