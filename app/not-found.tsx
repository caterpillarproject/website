import Link from 'next/link';
import HomeLayout from './(home)/layout';

export default function NotFound() {
  return (
    <HomeLayout params={Promise.resolve({})}>
      <section className="citations">
        <h1>Page not found</h1>
        <p>
          This page does not exist or has moved. Try the <Link href="/docs">documentation</Link> or the{' '}
          <Link href="/">home page</Link>.
        </p>
      </section>
    </HomeLayout>
  );
}
