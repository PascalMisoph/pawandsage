import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

test('sitemap contains exactly the indexable blog pages after consolidation', (t) => {
  const xml = readFileSync('dist/sitemap-0.xml', 'utf8');
  const sitemap = Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g), ([, loc]) => new URL(loc).pathname.replace(/\/$/, ''));
  const listed = sitemap.filter((url) => url.startsWith('/blog/')).sort();
  const redirects = JSON.parse(readFileSync('tests/fixtures/approved-redirects.json', 'utf8'));
  const sources = new Set(redirects.map(({ source }) => source));
  assert.deepEqual(sitemap.filter((url) => sources.has(url)), []);

  const built = readdirSync('dist/blog', { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `/blog/${entry.name}`);
  const noindex = JSON.parse(readFileSync('tests/fixtures/noindex-slugs.json', 'utf8'));
  const noindexPaths = noindex.map((slug) => `/blog/${slug}`);
  assert.equal(noindexPaths.length, 13);
  assert.equal(built.length, 84);
  assert.ok(sitemap.includes('/guides/is-it-safe-for-cats'));
  const indexable = built.filter((path) => {
    const html = readFileSync(`dist${path}/index.html`, 'utf8');
    return !/<meta name="robots" content="[^"]*\bnoindex\b/i.test(html);
  }).sort();
  assert.deepEqual(built.filter((path) => !indexable.includes(path)).sort(), noindexPaths);
  for (const path of noindexPaths) {
    assert.match(readFileSync(`dist${path}/index.html`, 'utf8'), /<meta name="robots" content="noindex, follow">/);
    assert.ok(!sitemap.includes(path), path);
  }
  assert.equal(listed.length, 71);
  assert.deepEqual(listed, indexable);
  t.diagnostic(`${listed.length} blog URLs, ${built.length - indexable.length} noindex articles`);
});
