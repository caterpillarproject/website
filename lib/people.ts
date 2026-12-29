export interface Person {
  name: string;
  /** Affiliation, last updated in December 2026. */
  role: string;
  image: string;
  url?: string;
}

export const people: Person[] = [
  { name: 'Anna Frebel', role: 'PI, MIT', image: 'annafrebel.jpg', url: 'https://annafrebel.com/' },
  { name: "Brian O'Shea", role: 'PI, MSU', image: 'brianoshea.png', url: 'https://web.pa.msu.edu/people/osheabr/' },
  { name: 'Brendan Griffen', role: 'Project Lead (fmr. MIT)', image: 'brendangriffen.png', url: 'https://www.brendangriffen.com' },
  { name: 'Alex Ji', role: 'University of Chicago', image: 'alexji.jpg', url: 'https://alexji.com/' },
  { name: 'Greg Dooley', role: 'fmr. MIT', image: 'gregdooley.png' },
  { name: 'Facundo Gómez', role: 'University of La Serena', image: 'facundogomez.jpg', url: 'https://cata.cl/en/integrante/facundo-ariel-gomez/' },
  { name: 'Mark Vogelsberger', role: 'MIT', image: 'markvogelsberger.png', url: 'https://web.mit.edu/physics/people/faculty/vogelsberger_mark.html' },
  { name: 'Kaley Brauer', role: 'Harvard University', image: 'kaleybrauer.png', url: 'https://www.kaleybrauer.com/' },
  { name: 'Benoit Côté', role: 'Argonne National Laboratory', image: 'benoitcote.jpg', url: 'https://www.alcf.anl.gov/about/people/benoit-cote' },
];
