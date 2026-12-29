// Fetches every paper that cites the Caterpillar flagship paper from OpenAlex
// and writes content/citations.json. Run weekly by .github/workflows/citations.yml.
// Set OPENALEX_API_KEY (optional, free) if requests are refused for being over the shared limit.
import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../content/citations.json', import.meta.url);
const flagship = 'W2114410645'; // doi:10.3847/0004-637X/818/1/10
const fields =
  'id,doi,title,publication_year,publication_date,type,authorships,primary_location,is_retracted';

async function getPage(cursor) {
  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('filter', `cites:${flagship}`);
  url.searchParams.set('select', fields);
  url.searchParams.set('per-page', '200');
  url.searchParams.set('cursor', cursor);
  if (process.env.OPENALEX_API_KEY) url.searchParams.set('api_key', process.env.OPENALEX_API_KEY);

  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (res.ok) return res.json();
    if (attempt === 4) throw new Error(`OpenAlex answered ${res.status}`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 5_000));
  }
}

const cleanTitle = (title) =>
  title.replace(/<[^>]+>/g, '').replaceAll('$', '').replace(/\s+/g, ' ').trim();

const works = [];
for (let cursor = '*'; cursor; ) {
  const page = await getPage(cursor);
  works.push(...page.results);
  cursor = page.results.length ? page.meta.next_cursor : null;
}

const papers = works
  .filter((work) => work.title && !work.is_retracted)
  .map((work) => ({
    id: work.id.split('/').pop(),
    title: cleanTitle(work.title),
    authors: work.authorships.slice(0, 3).map((a) => a.author.display_name),
    authorCount: work.authorships.length,
    venue: work.primary_location?.source?.display_name ?? null,
    type: work.type,
    year: work.publication_year,
    date: work.publication_date,
    url: work.doi ?? work.id,
  }))
  .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

// A sudden drop means a bad response, so keep the existing list.
const previous = await readFile(file, 'utf8').then(JSON.parse, () => ({ papers: [] }));
if (papers.length === 0 || papers.length < previous.papers.length * 0.8)
  throw new Error(`Got ${papers.length} papers, previously ${previous.papers.length}. Not saving.`);

const updated = new Date().toISOString().slice(0, 10);
await writeFile(file, `${JSON.stringify({ updated, papers }, null, 2)}\n`);
console.log(`${papers.length} papers (previously ${previous.papers.length})`);
