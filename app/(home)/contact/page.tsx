import type { Metadata } from 'next';
import { ContactForm } from '@/components/contact-form';
import { isTopic } from '@/lib/contact';
import { slackUrl } from '@/lib/shared';

export const metadata: Metadata = {
  title: 'Contact',
  description:
    'Contact the Caterpillar Project about data requests, collaborations and technical questions.',
  alternates: { canonical: '/contact' },
};

export default async function ContactPage({ searchParams }: PageProps<'/contact'>) {
  const { topic } = await searchParams;
  return (
    <>
      <div className="method-title">
        <h1>Contact us</h1>
        <p>
          Your message goes to the project lead by email. Choosing a subject adds a short outline
          of what we need to know. For quick questions, use <a href={slackUrl}>Slack</a>.
        </p>
      </div>
      <section className="contact-page">
        <ContactForm initial={isTopic(topic) ? topic : undefined} />
      </section>
    </>
  );
}
