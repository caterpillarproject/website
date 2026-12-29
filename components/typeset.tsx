/** Shows an expression that lib/tex.tsx has already typeset. */
export function Typeset({ html }: { html: string }) {
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}
