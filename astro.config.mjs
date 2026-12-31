import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';
import { getRegistryDigest } from './src/lib/merchants.mjs';
import rehypeAffiliateLinks from './src/lib/rehype-affiliate-links.mjs';
import rehypeFunnelBox from './src/lib/rehype-funnel-box.mjs';
import rehypeTableScroll from './src/lib/rehype-table-scroll.mjs';
import amazonTagsIntegration from './src/lib/amazon-tags-integration.mjs';

// lastmod for blog posts in the sitemap: frontmatter `updatedDate ?? pubDate`.
// Other pages (home, hubs, guides, about...) get no lastmod rather than a fake build time.
function readPostMetadata() {
  const dir = path.resolve('./src/content/blog');
  const lastmods = new Map();
  const noindex = new Set();
  for (const file of fs.readdirSync(dir)) {
    if (!/\.mdx?$/.test(file)) continue;
    const frontmatter = fs.readFileSync(path.join(dir, file), 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
    const field = (name) => frontmatter.match(new RegExp(`^${name}:\\s*['"]?([^'"\\r\\n#]+?)['"]?\\s*$`, 'm'))?.[1];
    const slug = file.replace(/\.mdx?$/, '');
    if (/^noindex:[ \t]*true[ \t]*(?:#.*)?$/m.test(frontmatter)) noindex.add(slug);
    const value = field('updatedDate') ?? field('pubDate');
    if (!value) continue;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) continue;
    // Keep date-only values as dates; full timestamps stay full ISO timestamps.
    const lastmod = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : date.toISOString();
    lastmods.set(slug, lastmod);
  }
  return { lastmods, noindex };
}
const { lastmods: postLastmods, noindex } = readPostMetadata();
const blogSlug = (page) => new URL(page).pathname.match(/^\/blog\/([^/]+)\/?$/)?.[1];
const registryDigest = getRegistryDigest();
// Re-render cached articles when funnel picks or their link tiers change.
const funnelsDigest = createHash('sha256').update(fs.readFileSync('./src/lib/funnels.mjs')).digest('hex');
const linkTiersDigest = createHash('sha256').update(fs.readFileSync('./src/lib/link-tiers.json')).digest('hex');

export default defineConfig({
  site: 'https://www.pawandsage.com',
  trailingSlash: 'never',
  build: {
    // Inline the (small, ~20 KB) CSS so it no longer blocks first render.
    inlineStylesheets: 'always',
  },
  integrations: [
    {
      name: 'product-catalog',
      hooks: {
        'astro:build:start': async () => {
          await import('./src/data/products/index.mjs');
        },
      },
    },
    mdx(),
    sitemap({
      filter: (page) => !page.includes('/draft/') && !page.includes('/catplay') && !noindex.has(blogSlug(page)),
      serialize(item) {
        const slug = blogSlug(item.url);
        const lastmod = slug ? postLastmods.get(slug) : undefined;
        if (lastmod) {
          item.lastmod = lastmod;
        } else {
          delete item.lastmod;
        }
        return item;
      },
    }),
    amazonTagsIntegration(),
  ],
  markdown: {
    // Bump `version` whenever the plugin changes: it alters the config digest so
    // Astro's content cache (also restored on Vercel) re-renders every article.
    rehypePlugins: [
      [rehypeFunnelBox, { version: 11, registryDigest, linkTiersDigest, funnelsDigest }],
      [rehypeAffiliateLinks, { version: 6, registryDigest }],
      [rehypeTableScroll, { version: 1 }],
    ],
    shikiConfig: {
      theme: 'github-light',
    },
  },
});
