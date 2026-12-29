export const positions = [
  'Undergraduate student',
  'Graduate student',
  'Postdoctoral researcher',
  'Research scientist or staff',
  'Faculty',
  'Teacher or science communicator',
  'Other',
] as const;

/** Subjects of the contact form, each with a starting text for the message. */
export const topics = {
  data: {
    label: 'Data request',
    template: `I would like to request Caterpillar data.

Halos (e.g. Cat-1 to Cat-24):
Resolution levels (LX11 to LX14):
Snapshots or redshifts:
Data products (halo catalogues, merger trees, particle data):
Scientific goal:
Collaborators:
`,
  },
  collaboration: {
    label: 'Collaboration or authorship',
    template: `I would like to discuss a project that uses the Caterpillar suite.

Project summary:
Data needed:
People involved:
Timeline:
`,
  },
  technical: {
    label: 'Technical question',
    template: `I have a question about the simulations or data products.

Halo and resolution level:
Data product or code:
What I tried:
Question:
`,
  },
  website: {
    label: 'Website or documentation error',
    template: `I found a problem on the website.

Page:
What is wrong:
`,
  },
  other: { label: 'Something else', template: '' },
} as const;

export type Topic = keyof typeof topics;

export const isTopic = (value: unknown): value is Topic =>
  typeof value === 'string' && Object.hasOwn(topics, value);

export const limits = { name: 100, email: 200, institution: 200, message: 5000 };
