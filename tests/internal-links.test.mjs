import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { parse } from 'parse5';
import { builtFile, containsId } from '../scripts/verify-redirects.mjs';

function* hrefs(node) {
  for (const { name, value } of node.attrs ?? []) {
    if (name === 'href') yield { href: value, isAnchor: node.tagName === 'a' };
  }
  for (const child of node.childNodes ?? []) yield* hrefs(child);
}

const safetyHub = '/guides/is-it-safe-for-cats';

test('built HTML and text indexes link to live blog and guide pages', (t) => {
  const redirects = JSON.parse(readFileSync('vercel.json', 'utf8')).redirects;
  const sources = new Set(redirects.map(({ source }) => source));
  const noindex = new Set(JSON.parse(readFileSync('tests/fixtures/noindex-slugs.json', 'utf8')).map((slug) => `/blog/${slug}`));
  const isHub = (path) => /^\/(?:blog$|compare$|author\/pascal-misoph$|categories\/|guides\/)/.test(path);
  const destinations = new Set(redirects.map(({ destination }) => destination));
  const checkedAnchors = new Map();
  const failures = [];
  let checked = 0;
  for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
    const file = join(entry.parentPath, entry.name);
    const page = file.slice('dist'.length).replace(/index\.html$/, '');
    const pagePath = page.replace(/\/$/, '');
    for (const { href, isAnchor } of hrefs(parse(readFileSync(file, 'utf8')))) {
      if (!href) continue;
      const link = URL.parse(href, `https://www.pawandsage.com${page}`);
      if (!link || !['www.pawandsage.com', 'pawandsage.com'].includes(link.hostname)) continue;
      const path = link.pathname.replace(/\/$/, '');
      if (!path.startsWith('/blog/') && !path.startsWith('/guides/')) continue;
      if (isHub(pagePath) && noindex.has(path)) failures.push(`${file} lists noindex page ${href}`);
      checked++;
      const targetFile = builtFile(path);
      if (sources.has(path) || !targetFile || (isAnchor && path.startsWith('/blog/') && path === pagePath && !link.hash)) {
        failures.push(`${file} → ${href}`);
        continue;
      }
      const destination = path + link.hash;
      if (link.hash && (path === safetyHub || destinations.has(destination))) {
        if (!checkedAnchors.has(destination)) {
          checkedAnchors.set(destination, containsId(parse(readFileSync(targetFile, 'utf8')), link.hash.slice(1)));
        }
        if (!checkedAnchors.get(destination)) failures.push(`${file} → ${href}`);
      }
    }
  }
  for (const file of ['dist/llms.txt', 'dist/llms-full.txt']) {
    const content = readFileSync(file, 'utf8');
    for (const [href] of content.matchAll(/https?:\/\/(?:www\.)?pawandsage\.com\/(?:blog|guides)\/[a-z\d-]+(?:#[a-z\d-]+)?/g)) {
      const { pathname, hash } = new URL(href);
      const target = builtFile(pathname);
      if (sources.has(pathname) || noindex.has(pathname) || !target ||
          (pathname === safetyHub && hash && !containsId(parse(readFileSync(target, 'utf8')), hash.slice(1)))) {
        failures.push(`${file} → ${href}`);
      }
    }
  }
  assert.deepEqual(failures, []);
  t.diagnostic(`${checked} blog and guide links checked, ${failures.length} violations`);
});
