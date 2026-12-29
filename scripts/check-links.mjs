// Crawls the running site and fails on broken internal links, anchors or images.
// Usage: node scripts/check-links.mjs [http://localhost:3000]
const base = process.argv[2] ?? 'http://localhost:3000';
const pages = new Map();
const assets = new Set();
const anchors = [];
const problems = [];
const decode = (s) => s.replaceAll('&amp;', '&');

async function crawl(path, from) {
  if (pages.has(path)) return;
  pages.set(path, null);
  const res = await fetch(base + path);
  if (!res.ok) return problems.push(`${res.status} ${path} (linked from ${from})`);
  if (!res.headers.get('content-type')?.includes('text/html')) return;
  const html = await res.text();
  pages.set(path, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => decode(m[1]))));
  for (const [, src] of html.matchAll(/<img[^>]+src="(\/[^"]+)"/g)) assets.add(decode(src));
  const next = [];
  for (const [, raw] of html.matchAll(/<a[^>]+href="([/#][^"]*)"/g)) {
    const url = new URL(decode(raw), base + path);
    if (url.hash) anchors.push([url.pathname, decodeURIComponent(url.hash.slice(1)), path]);
    next.push(url.pathname);
  }
  await Promise.all(next.map((p) => crawl(p, path)));
}

await crawl('/', 'start');
for (const loc of (await (await fetch(`${base}/sitemap.xml`)).text()).matchAll(/<loc>([^<]+)/g))
  await crawl(new URL(loc[1]).pathname, 'sitemap');
for (const [path, id, from] of anchors)
  if (pages.get(path) && !pages.get(path).has(id)) problems.push(`missing #${id} on ${path} (linked from ${from})`);
await Promise.all(
  [...assets].map(async (src) => {
    const res = await fetch(base + src);
    if (!res.ok) problems.push(`${res.status} image ${src}`);
  }),
);
console.log(`${pages.size} pages, ${assets.size} images, ${anchors.length} anchors checked`);
if (problems.length) {
  console.error([...new Set(problems)].join('\n'));
  process.exit(1);
}
