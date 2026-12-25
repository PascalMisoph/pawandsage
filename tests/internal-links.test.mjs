import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { parse } from 'parse5';
import { builtFile } from '../scripts/verify-redirects.mjs';

function* hrefs(node) {
  for (const { name, value } of node.attrs ?? []) {
    if (name === 'href') yield value;
  }
  for (const child of node.childNodes ?? []) yield* hrefs(child);
}

test('built HTML links to live blog pages', (t) => {
  const redirects = JSON.parse(readFileSync('vercel.json', 'utf8')).redirects;
  const sources = new Set(redirects.map(({ source }) => source));
  const failures = [];
  let checked = 0;
  for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
    const file = join(entry.parentPath, entry.name);
    const page = file.slice('dist'.length).replace(/index\.html$/, '');
    for (const href of hrefs(parse(readFileSync(file, 'utf8')))) {
      if (!href) continue;
      const link = URL.parse(href, `https://www.pawandsage.com${page}`);
      if (!link || !['www.pawandsage.com', 'pawandsage.com'].includes(link.hostname)) continue;
      const path = link.pathname.replace(/\/$/, '');
      if (!path.startsWith('/blog/')) continue;
      checked++;
      if (sources.has(path) || !builtFile(path)) failures.push(`${file} → ${href}`);
    }
  }
  assert.deepEqual(failures, []);
  t.diagnostic(`${checked} blog links checked, ${failures.length} violations`);
});
