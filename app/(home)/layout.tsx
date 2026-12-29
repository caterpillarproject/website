import { Source_Serif_4 } from 'next/font/google';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { baseOptions } from '@/lib/layout.shared';

const serif = Source_Serif_4({ subsets: ['latin'], axes: ['opsz'], variable: '--font-serif' });

// These pages have one fixed palette, so there is no theme switch.
export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <div className={`dark home ${serif.variable}`}>
      <HomeLayout {...baseOptions()} themeSwitch={{ enabled: false }}>
        {children}
      </HomeLayout>
    </div>
  );
}
