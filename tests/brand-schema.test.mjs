import assert from 'node:assert/strict';
import test from 'node:test';
import { dev } from 'astro';

test('JSON-LD contains both brand alternate names and the Person LinkedIn profile', async (t) => {
  const server = await dev({
    root: new URL('../', import.meta.url),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0 },
  });
  t.after(() => server.stop());

  const response = await fetch(`http://127.0.0.1:${server.address.port}/about`);
  assert.equal(response.status, 200);
  const html = await response.text();
  const schemas = Array.from(
    html.matchAll(/<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ([, json]) => JSON.parse(json),
  );

  for (const type of ['Organization', 'WebSite']) {
    const schema = schemas.find((item) => item['@type'] === type);
    assert.ok(schema, `Missing ${type} JSON-LD`);
    assert.deepEqual(schema.alternateName, ['Paw and Sage', 'pawandsage.com']);
  }

  const person = schemas.find((item) => item['@type'] === 'Person');
  assert.ok(person, 'Missing Person JSON-LD');
  assert.ok(Array.isArray(person.sameAs), 'Person sameAs must be an array');
  assert.ok(person.sameAs.includes('https://www.linkedin.com/in/pascal-misoph'));
});
