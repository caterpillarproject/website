export interface Person {
  name: string;
  /** Affiliation as listed on the previous site, last updated in 2019. */
  role: string;
  image: string;
  url?: string;
}

export const people: Person[] = [
  { name: 'Anna Frebel', role: 'PI, MIT', image: 'annafrebel.jpg', url: 'http://www.annafrebel.com' },
  { name: "Brian O'Shea", role: 'PI, MSU', image: 'brianoshea.png', url: 'https://cmse.msu.edu/directory/faculty/brian-o-shea/' },
  { name: 'Brendan Griffen', role: 'Project Lead (fmr. MIT)', image: 'brendangriffen.png', url: 'https://www.brendangriffen.com' },
  { name: 'Alex Ji', role: 'Carnegie Observatory', image: 'alexji.jpg', url: 'http://www.alexji.com/' },
  { name: 'Greg Dooley', role: 'Graduated (fmr. MIT)', image: 'gregdooley.png' },
  { name: 'Facundo Gómez', role: 'University of La Serena', image: 'facundogomez.jpg' },
  { name: 'Mark Vogelsberger', role: 'MIT', image: 'markvogelsberger.png', url: 'https://web.mit.edu/physics/people/faculty/vogelsberger_mark.html' },
  { name: 'Kaley Brauer', role: 'MIT', image: 'kaleybrauer.png', url: 'https://www.mit.edu/~kbrauer/' },
  { name: 'Benoit Côté', role: 'MSU', image: 'benoitcote.jpg', url: 'https://astro.natsci.msu.edu/people/benoit-cote/' },
];
