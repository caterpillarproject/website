import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import { defineConfig } from 'fumadocs-mdx/config';

export default defineConfig({
  mdxOptions: {
    remarkPlugins: [remarkMath],
    // must run before the syntax highlighter
    rehypePlugins: (v) => [rehypeKatex, ...v],
  },
});
