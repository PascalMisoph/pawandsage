import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';

const root = new URL('../', import.meta.url);
const json = (file) => JSON.parse(readFileSync(new URL(file, root), 'utf8'));
const origin = 'https://www.pawandsage.com';

export function builtFile(path) {
  const relative = path.replace(/^\//, '');
  return [`dist/${relative}/index.html`, `dist/${relative}`]
    .map((file) => fileURLToPath(new URL(file, root)))
    .find((file) => statSync(file, { throwIfNoEntry: false })?.isFile());
}

function containsId(node, id) {
  return node.attrs?.some((attr) => attr.name === 'id' && attr.value === id) ||
    node.childNodes?.some((child) => containsId(child, id));
}

export function validateLocalRedirects() {
  const { redirects } = json('vercel.json');
  assert.deepEqual(redirects, json('tests/fixtures/approved-redirects.json'));
  assert.equal(redirects.length, 26, 'Expected 25 Sprint 1 redirects and one legacy redirect');
  const sources = new Set(redirects.map(({ source }) => source));
  assert.equal(sources.size, redirects.length, 'Duplicate redirect sources');

  for (const { source, destination, permanent } of redirects) {
    assert.equal(permanent, true, source);
    assert.match(source, /^\/blog\/[a-z\d-]+$/);
    assert.match(destination, /^\/blog\/[a-z\d-]+(?:#[a-z\d-]+)?$/);
    const slug = source.slice('/blog/'.length);
    for (const extension of ['md', 'mdx']) {
      assert.ok(!existsSync(new URL(`src/content/blog/${slug}.${extension}`, root)), `${source} still in content`);
    }
    assert.ok(!builtFile(source), `${source} still built`);

    const target = new URL(destination, origin);
    assert.ok(!sources.has(target.pathname), `Redirect chain from ${source}`);
    const file = builtFile(target.pathname);
    assert.ok(file, `Missing redirect target ${destination}`);
    if (target.hash) {
      assert.ok(containsId(parse(readFileSync(file, 'utf8')), target.hash.slice(1)), `Missing redirect anchor ${destination}`);
    }
  }
  return redirects;
}

async function verifyPreview(previewUrl, redirects) {
  const preview = new URL(previewUrl);
  const failures = [];
  for (const { source, destination } of redirects) {
    try {
      const expected = new URL(destination, preview);
      const response = await fetch(new URL(source, preview), { redirect: 'manual', signal: AbortSignal.timeout(10000) });
      await response.body?.cancel();
      assert.ok([301, 308].includes(response.status), `expected 301 or 308, received ${response.status}`);
      const location = response.headers.get('location');
      assert.ok(location, 'missing Location header');
      assert.equal(new URL(location, preview).href, expected.href, 'unexpected redirect destination');
      const target = await fetch(expected, { redirect: 'manual', signal: AbortSignal.timeout(10000) });
      await target.body?.cancel();
      assert.equal(target.status, 200, `${destination} status`);
    } catch (error) {
      failures.push(`${source}: ${error.message}`);
    }
  }
  assert.deepEqual(failures, [], 'Preview redirect violations');
  console.log(`Verified ${redirects.length} Sprint 1 redirects on ${preview.origin}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const preview = process.argv[2];
  if (preview) {
    const approved = json('tests/fixtures/approved-redirects.json');
    await verifyPreview(preview, approved.filter(({ source }) => source !== '/blog/low-effort-enrichment-products-busy-owners'));
  } else {
    const redirects = validateLocalRedirects();
    console.log(`Validated ${redirects.length} redirects locally (25 Sprint 1, 1 legacy).`);
  }
}
