import katex from 'katex';

/** Typesets LaTeX on the server, so that KaTeX itself is not sent to the browser. */
export const tex = (source: string) => katex.renderToString(source, { throwOnError: true });

export function Tex({ children }: { children: string }) {
  return <span dangerouslySetInnerHTML={{ __html: tex(children) }} />;
}

/** Typesets a set of expressions for a client component. */
export const texAll = <K extends string>(sources: Record<K, string>) =>
  Object.fromEntries(
    Object.entries<string>(sources).map(([key, source]) => [key, tex(source)]),
  ) as Record<K, string>;
