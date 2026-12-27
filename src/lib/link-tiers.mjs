// Tiered internal linking: may an editorial block on one page link to another?
// The registry (link-tiers.json) gives every sitemap URL a tier and lists the noindex posts.
//   T1 primary money pages · T2 comparisons, reviews, narrower guides, tools · T3 informational pages and hubs
//   utility: home, blog archive, start page, trust and legal pages (outside the hierarchy)
// Links may go up or sideways, never down. Header, footer, breadcrumbs and the category
// label above article titles are navigation and are not covered.
// Checked on the built site by tests/tiered-linking.test.mjs.
import registry from './link-tiers.json' with { type: 'json' };

const { ranks, tiers, noindexTargetWhitelist } = registry;
const noindex = new Set(registry.noindex);
const untiered = new Set(registry.untiered);

/** Site path without origin, query string, #fragment or trailing slash. */
export function normalizePath(href) {
  return new URL(href, 'https://www.pawandsage.com').pathname.replace(/\/+$/, '') || '/';
}

/** 'T1' | 'T2' | 'T3' | 'utility' | 'noindex' | 'untiered'. Unknown paths throw, so new articles must be given a tier. */
export function tierOf(href) {
  const path = normalizePath(href);
  if (Object.hasOwn(tiers, path)) return tiers[path];
  if (noindex.has(path)) return 'noindex';
  if (untiered.has(path)) return 'untiered';
  throw new Error(`No link tier for ${path}. Add it to src/lib/link-tiers.json.`);
}

/** Whether an editorial block on `from` may link to `to`. */
export function canLink(from, to) {
  const source = tierOf(from);
  const target = tierOf(to);
  if (source === 'untiered' || target === 'untiered') return true;
  if (target === 'noindex') {
    // Noindex posts keep the links they already have to each other.
    return source === 'noindex' || Boolean(noindexTargetWhitelist[normalizePath(to)]?.includes(source));
  }
  if (source === 'utility' || target === 'utility') return true;
  return ranks[target] <= ranks[source];
}

/** Curated "Read next" paths for an article, or null when it has no entry. */
export function relatedPathsFor(href) {
  return registry.related[normalizePath(href)] ?? null;
}
