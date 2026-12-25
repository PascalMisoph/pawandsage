# Sprint 1 fixtures

The URL baseline comes from `git archive main` at `c998dc14f62a9f40746fc0492efb7e8a3ad32505`. The archive was extracted into a temporary directory and built with `npm run build`. Routes were taken from the successful build log, with each HTML index normalized to its public path. Root XML, text and web manifest endpoints emitted into `dist` were also included. Static images and build assets are outside this route inventory.

Run `npm test` to build the current worktree before checking redirects, URLs, links and sitemap output.

After building, run `node scripts/verify-redirects.mjs` to validate the local redirect config and built destinations. Pass a preview URL as the first argument to check live redirect statuses, exact destinations (including fragments), and destination responses.
