import { BookOpen, ChartSpline, Mail, Orbit, Quote, Users } from 'lucide-react';
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { appName, gitConfig } from './shared';

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: appName,
    },
    links: [
      { text: 'Docs', icon: <BookOpen />, url: '/docs', active: 'nested-url' },
      { text: 'Method', icon: <Orbit />, url: '/method' },
      { text: 'Results', icon: <ChartSpline />, url: '/results' },
      { text: 'Citations', icon: <Quote />, url: '/citations' },
      { text: 'People', icon: <Users />, url: '/#people' },
      { text: 'Contact', icon: <Mail />, url: '/#contact' },
    ],
    githubUrl: `https://github.com/${gitConfig.user}`,
  };
}
