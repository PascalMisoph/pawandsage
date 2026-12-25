import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'astro';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('JSON-LD contains both brand alternate names and the Person LinkedIn profile', async (t) => {
  const root = new URL('../', import.meta.url);
  await mkdir(new URL('.astro/', root), { recursive: true });
  const output = await mkdtemp(fileURLToPath(new URL('.astro/schema-test-', root)));
  t.after(() => rm(output, { recursive: true, force: true }));
  await build({
    root,
    outDir: output,
    logLevel: 'error',
  });

  async function schemasAt(path) {
    const html = await readFile(join(output, path, 'index.html'), 'utf8');
    return Array.from(
      html.matchAll(/<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
      ([, json]) => JSON.parse(json),
    );
  }

  const schemas = await schemasAt('/about');
  for (const type of ['Organization', 'WebSite']) {
    const schema = schemas.find((item) => item['@type'] === type);
    assert.ok(schema, `Missing ${type} JSON-LD`);
    assert.deepEqual(schema.alternateName, ['Paw and Sage', 'pawandsage.com']);
  }

  const profile = (await schemasAt('/author/pascal-misoph')).find((item) => item['@type'] === 'ProfilePage');
  const blog = (await schemasAt('/blog/litter-robot-4-review')).find((item) => item['@type'] === 'BlogPosting');
  const sitePerson = schemas.find((item) => item['@type'] === 'Person');

  for (const person of [sitePerson, profile?.mainEntity]) {
    assert.equal(person?.['@type'], 'Person');
    assert.equal(person.name, 'Pascal Paternoga');
    assert.equal(person.alternateName, 'Pascal Misoph');
    assert.deepEqual(person.sameAs, ['https://www.linkedin.com/in/pascal-misoph']);
  }

  assert.equal(blog?.author?.['@id'], sitePerson['@id']);
  assert.equal(blog.author.name, 'Pascal Paternoga');
  assert.equal(blog.author.alternateName, 'Pascal Misoph');

  const report = await readFile(join(output, 'reports/automatic-litter-box-market-report-2027/index.html'), 'utf8');
  const disclosure = report.indexOf('We may earn a commission if you buy through links on this page, at no extra cost to you.');
  const firstAffiliate = report.indexOf('data-umami-event="affiliate-click"');
  assert.ok(disclosure >= 0 && firstAffiliate > disclosure, 'Commission disclosure must precede affiliate links');
});
