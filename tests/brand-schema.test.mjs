import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';

const output = 'dist';
const labPositioning = /\b(?:product[-\s]+testing|test|product)\s+lab\b/i;

test('JSON-LD contains both brand alternate names and the Person LinkedIn profile', async () => {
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

test('author and methodology pages avoid claims of personal ownership or product testing', async (t) => {
  for (const route of ['author/pascal-misoph', 'how-we-pick']) {
    const html = await readFile(join(output, route, 'index.html'), 'utf8');
    assert.doesNotMatch(html, /\b(?:two cats|we tested|in our home|hands-on)\b/i, route);
    assert.doesNotMatch(html, labPositioning, route);
    t.diagnostic(`/${route}: 0 matches for “two cats” or testing claims`);
  }
});

test('website text avoids the disallowed positioning phrase and review ratings schema', async (t) => {
  const violations = [];
  const binary = new Set(['.avif', '.gif', '.ico', '.jpg', '.jpeg', '.pdf', '.png', '.webp', '.woff', '.woff2']);
  for (const root of [output, 'src', 'public']) {
    const entries = await readdir(root, { recursive: true, withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || binary.has(extname(entry.name).toLowerCase())) continue;
      const file = join(entry.parentPath, entry.name);
      const content = await readFile(file, 'utf8');
      if (/decision\s+desk/i.test(content)) violations.push(`${file}: banned positioning phrase`);
      if (root === output && labPositioning.test(content)) violations.push(`${file}: banned lab positioning`);
      if (root === output && /AggregateRating|ratingValue|"@type"\s*:\s*"Review"/.test(content)) {
        violations.push(`${file}: review ratings schema`);
      }
    }
  }
  assert.deepEqual(violations, []);
  t.diagnostic('0 matches for banned positioning phrases or review ratings schema');
});

test('safety guide schema describes 34 entries without medical or review ratings markup', async () => {
  const html = await readFile(join(output, 'guides/is-it-safe-for-cats/index.html'), 'utf8');
  const schemas = Array.from(html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ([, json]) => JSON.parse(json));
  const collection = schemas.find((schema) => schema['@type'] === 'CollectionPage');
  assert.equal(collection?.mainEntity?.numberOfItems, 34);
  assert.equal(collection.mainEntity.itemListElement.length, 34);
  assert.doesNotMatch(JSON.stringify(schemas), /"@type":"(?:Review|AggregateRating|MedicalWebPage)"|"ratingValue"/);
});
