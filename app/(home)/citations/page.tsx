import type { Metadata } from 'next';
import citations from '@/content/citations.json';
import { paperUrl } from '@/lib/shared';

export const metadata: Metadata = {
  title: 'Citations',
  description: 'Papers that cite the Caterpillar Project flagship paper, updated weekly.',
  alternates: { canonical: '/citations' },
};

type Paper = (typeof citations.papers)[number];

function details({ authors, authorCount, venue, type }: Paper) {
  const names = authors.join(', ') + (authorCount > authors.length ? ' et al.' : '');
  return [names, venue, type === 'dissertation' && 'Thesis'].filter(Boolean).join(' · ');
}

export default function CitationsPage() {
  const years = [...Map.groupBy(citations.papers, (paper) => paper.year)].sort((a, b) => b[0] - a[0]);
  const updated = new Date(citations.updated).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return (
    <section className="citations">
      <h1>Cited by {citations.papers.length} papers</h1>
      <p>
        Work that cites the <a href={paperUrl}>Caterpillar flagship paper</a>, newest first. The
        list comes from <a href="https://openalex.org/W2114410645">OpenAlex</a> and is checked every
        week, most recently on {updated}. Counts differ between databases.
      </p>
      {years.map(([year, papers]) => (
        <div key={year} className="year">
          <h2>{year}</h2>
          <ul>
            {papers.map((paper) => (
              <li key={paper.id}>
                <a href={paper.url}>{paper.title}</a>
                <p>{details(paper)}</p>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
