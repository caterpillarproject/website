import { startAnalytics } from '@/lib/analytics';

// after the page has loaded, so that it never delays the content
if (document.readyState === 'complete') void startAnalytics();
else addEventListener('load', () => void startAnalytics(), { once: true });
