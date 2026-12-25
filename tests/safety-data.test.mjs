import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { load } from 'js-yaml';
import { parse } from 'parse5';
import { safetyEntries, safetyByKind, safetyById, safetyPath, safetySections } from '../src/lib/safety.ts';
import { builtFile, containsId } from '../scripts/verify-redirects.mjs';

test('the safety dataset validates and traces each entry to its source article', () => {
  assert.equal(safetyEntries.length, 34);
  assert.equal(safetyById.size, 34);
  assert.deepEqual(safetySections.map(({ kind }) => safetyByKind[kind].length), [20, 10, 4]);
  const derivedIds = new Set(['lilies', 'poinsettia', 'holly', 'mistletoe', 'amaryllis', 'xylitol', 'turkey']);
  for (const entry of safetyEntries) {
    const dir = entry.article ? 'src/content/blog' : 'archive/merged-blog';
    const sourceFile = ['md', 'mdx'].map((ext) => join(dir, `${entry.sourceSlug}.${ext}`)).find(existsSync);
    assert.ok(sourceFile, entry.id);
    assert.notEqual(entry.sourceSlug, 'summer-dangers-for-cats');
    const text = readFileSync(sourceFile, 'utf8');
    for (const { url } of entry.sources) assert.ok(text.includes(url), `${entry.id}: ${url}`);
    const { safety, updatedDate, pubDate } = load(/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)[1]);
    assert.equal(entry.checkedOn, new Date(updatedDate ?? pubDate).toISOString().slice(0, 10), entry.id);
    if (!derivedIds.has(entry.id)) {
      for (const key of ['subject', 'kind', 'verdict']) assert.equal(entry[key], safety[key], `${entry.id} ${key}`);
      assert.equal(entry.sources[0].url, safety.sourceUrl, entry.id);
    }
  }
});

test('the standalone safety guide renders all row and section targets without reading the archive', () => {
  const html = parse(readFileSync(builtFile(safetyPath), 'utf8'));
  const sections = safetySections.flatMap(({ id, kind }) => [id, kind]);
  const redirectSections = new Set([...safetySections.map(({ id }) => id), 'holiday-plants']);
  for (const id of [...safetyById.keys(), ...sections, 'holiday-plants']) assert.ok(containsId(html, id), id);

  const redirects = JSON.parse(readFileSync('tests/fixtures/approved-redirects.json', 'utf8'))
    .filter(({ destination }) => destination.startsWith(safetyPath + '#'));
  assert.equal(redirects.length, 29);
  for (const { destination } of redirects) {
    const id = destination.split('#')[1];
    assert.ok(safetyById.has(id) || redirectSections.has(id), destination);
  }
  for (const entry of readdirSync('src', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(?:astro|[cm]?js|tsx?|json|mdx?)$/.test(entry.name)) continue;
    const file = join(entry.parentPath, entry.name);
    assert.doesNotMatch(readFileSync(file, 'utf8'), /merged-blog/, file);
  }
  for (const file of ['src/pages/guides/is-it-safe-for-cats.astro', 'src/components/SafetyDatabase.astro', 'src/components/SafetyCard.astro']) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /getBlogPosts|getCollection/, file);
  }
  const archive = readdirSync('archive/merged-blog').filter((name) => /\.mdx?$/.test(name));
  assert.equal(archive.length, 100);
  assert.ok(archive.includes('README.md'));
});
