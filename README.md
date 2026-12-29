# caterpillarproject.org

Website and documentation for the Caterpillar Project, built with [Next.js](https://nextjs.org) and [Fumadocs](https://fumadocs.dev).

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build
pnpm lint
pnpm types:check
pnpm check:links  # needs the site running, see scripts/check-links.mjs
```

| Path | Contents |
| --- | --- |
| `content/docs/` | Documentation pages (MDX) |
| `app/(home)/page.tsx` | Homepage |
| `lib/people.ts` | Team list |
| `lib/shared.ts` | Site name, paper and Slack links |
| `content/citations.json` | Papers citing the flagship paper, rewritten every Monday by `.github/workflows/citations.yml` |
| `next.config.mjs` | Redirects from the old site and docs.caterpillarproject.org |
| `public/files/` | Expansion factor lists linked from the docs |

The previous Hugo site is in the git history before this version.
