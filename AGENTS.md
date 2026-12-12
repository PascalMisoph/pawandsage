# AGENTS.md: content guidelines for Paw & Sage

Rules for anyone (human or agent) writing or editing articles in `src/content/blog`.

## Affiliate links

- **Give each product one clear purchase link per major decision section.** Link its first mention in the section, or use the comparison table or product CTA when one is present. In a comparison table, link each product once. Keep repeated mentions and headings plain when a linked table entry or CTA already serves that section.
  - Use the exact affiliate URL of that product's CTA, with the same ASIN and Amazon tag `pawandsage21-20`. If a product has no affiliate URL in the repo, leave it unlinked and flag it.
  - `ProductCard` (MDX) links the "Check price on Amazon" button and any optional image. The card title is plain text. Some existing raw `.md` cards also have legacy title links.
  - Keep the FTC disclosure and place a commission disclosure before the first affiliate link. On emergency articles, put the immediate action ahead of the disclosure and any product picks.
- Use normal Markdown links. `src/lib/rehype-affiliate-links.mjs` adds `rel="sponsored nofollow noopener"`, `target="_blank"` and the Umami `affiliate-click` event attributes. Positions include `inline-N` for body text, `heading-N` for headings, `table-N` for table cells, `title-N` for legacy card titles, `image-N` for card images, and `productcard-N` for CTAs or full affiliate cards.
- The build fails if a `ProductCard` link lacks `tag=pawandsage21-20`.

## Homepage and hero images

- The homepage uses a curated buying-guide list and a holiday featured block in `src/pages/index.astro`. Publish new articles with a correct `pubDate` and `draft: false` so they appear automatically on `/blog` and the category hubs. Homepage placement is curated separately.
- Every new article must ship with a hero image (`heroImage` + `heroAlt`, 1672×941 PNG in `public/blog/<slug>-hero.png`, same warm sage/cream editorial style).
