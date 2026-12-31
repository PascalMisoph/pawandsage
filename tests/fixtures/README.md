# Sprint 1 fixtures

The URL baseline comes from `git archive main` at `c998dc14f62a9f40746fc0492efb7e8a3ad32505`. The archive was extracted into a temporary directory and built with `npm run build`. Routes were taken from the successful build log, with each HTML index normalized to its public path. Root XML, text and web manifest endpoints emitted into `dist` were also included. Static images and build assets are outside this route inventory.

Run `npm test` to build the current worktree before checking redirects, URLs, links and sitemap output.

After building, run `node scripts/verify-redirects.mjs` to validate the local redirect config and built destinations. Pass a preview URL as the first argument to check live redirect statuses, exact destinations (including fragments), and destination responses.

Wave 2 adds 45 permanent redirects and points the legacy enrichment redirect directly to its surviving section. The 183-article URL baseline stays fixed. The Amazon cluster snapshot covers the 113 surviving articles, and the updated-date allowlist contains the 26 merge targets against `c2b5f55`.

Wave 3 adds 29 permanent redirects to the standalone safety guide. The Amazon cluster snapshot covers all 84 surviving articles. The noindex fixture lists the 13 articles excluded from the sitemap and discovery hubs. The live URL baseline and updated-date allowlist continue to anchor the checks.

Recovery P0 adds the seven automatic litter box articles that were substantively updated on 2026-12-31 to the updated-date allowlist. Check them on their own with `node scripts/check-updated-dates.mjs --allow-file tests/fixtures/updated-date-allowlist.json`.

Recovery P1 (Group B) adds six more articles that were substantively updated on 2026-12-31. The brush, camera and Litter Genie guides were already on the allowlist.
