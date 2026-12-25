import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import test from 'node:test';
import { parse } from 'parse5';
import { getAmazonTagForPath, rewriteAmazonTag } from '../src/lib/amazon-tags.mjs';

const fallback = 'pawandsage21-20';
const autoLitter = 'pawandsage-autolitter-20';
const care = 'pawandsage-care-20';
const tagByTopic = new Map([
  ['Litter-Robot / Automatic Litter Boxes', autoLitter],
  ['Cat Litter', 'pawandsage-litter-20'],
  ['Feeders', 'pawandsage-feeders-20'],
  ['Water Fountains', 'pawandsage-fountains-20'],
  ['Cat Food / Treats', 'pawandsage-food-20'],
  ['Toys / Enrichment', 'pawandsage-toys-20'],
  ['Travel / Outdoor / Carriers', 'pawandsage-travel-20'],
  ['Gifts / Deals / Tech / New Cat', 'pawandsage-gifts-20'],
  ['Toxic Plants / Safety', care],
  ['Behavior / Health', care],
  ['Seasonal Care / Comfort (cooling, heating, beds, grooming)', care],
]);
const validTags = new Set([fallback, ...tagByTopic.values()]);
const toolPages = new Set([
  'tools/automatic-litter-box-cost-calculator/index.html',
  'tools/automatic-litter-box-finder/index.html',
]);

async function readExpectedTags() {
  const inventory = await readFile('/workspace/pawandsage-ops/all-183-articles-summary.md', 'utf8')
    .catch(error => {
      if (['ENOENT', 'EACCES', 'EPERM', 'ENOTDIR'].includes(error.code)) return null;
      throw error;
    });
  const expected = new Map();
  function add(slug, topic) {
    assert.ok(tagByTopic.has(topic), `Unknown inventory topic: ${topic}`);
    assert.ok(!expected.has(slug), `Duplicate inventory slug: ${slug}`);
    expected.set(slug, tagByTopic.get(topic));
  }
  if (inventory !== null) {
    let topic;
    for (const line of inventory.split(/\r?\n/)) {
      const heading = /^### (.+) \(\d+\)$/.exec(line);
      if (heading) topic = heading[1];
      const row = /^\| ([a-z0-9]+(?:-[a-z0-9]+)+) \|/.exec(line);
      if (topic && row) add(row[1], topic);
    }
    assert.equal(expected.size, 183, 'Manual inventory is incomplete');
  } else {
    const snapshot = await readFile(new URL('./fixtures/amazon-cluster-inventory.tsv', import.meta.url), 'utf8');
    for (const line of snapshot.trim().split(/\r?\n/)) add(...line.split('\t'));
  }
  return expected;
}

test('Amazon cluster assignments and snapshot cover each current blog slug once', async () => {
  const contentSlugs = (await readdir('src/content/blog'))
    .filter(name => /\.mdx?$/.test(name))
    .map(name => name.replace(/\.mdx?$/, ''))
    .sort();
  const clusters = JSON.parse(await readFile('src/lib/amazon-clusters.json', 'utf8'));
  const snapshot = await readFile(new URL('./fixtures/amazon-cluster-inventory.tsv', import.meta.url), 'utf8');
  const assignments = Object.entries(clusters)
    .flatMap(([topic, slugs]) => slugs.map(slug => `${slug}\t${topic}`));
  assert.deepEqual(assignments.map(row => row.split('\t')[0]).sort(), contentSlugs);
  assert.deepEqual(snapshot.trim().split(/\r?\n/).sort(), assignments.sort());
});

function* schemaStrings(value) {
  if (typeof value === 'string') yield value;
  else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) yield* schemaStrings(item);
  }
}

function* htmlUrls(node) {
  for (const attribute of node.attrs ?? []) {
    if (attribute.name === 'href') yield attribute.value;
  }
  if (node.tagName === 'script' && node.attrs.some(attribute =>
    attribute.name === 'type' && attribute.value === 'application/ld+json')) {
    yield* schemaStrings(JSON.parse(node.childNodes[0].value));
  }
  for (const child of node.childNodes ?? []) yield* htmlUrls(child);
  if (node.content) yield* htmlUrls(node.content);
}

test('rewriting Amazon tags preserves query encoding and fragments', () => {
  const href = 'https://www.amazon.com/dp/B0899P22JQ?ref=a%20b&tag=old&other=a?b&%74ag=duplicate#details#more';
  assert.equal(rewriteAmazonTag(href, autoLitter),
    `https://www.amazon.com/dp/B0899P22JQ?ref=a%20b&other=a?b&tag=${autoLitter}#details#more`);
  for (const untouched of ['https://amzn.to/example', 'https://www.amazon.ca/dp/B0899P22JQ?tag=canada']) {
    assert.equal(rewriteAmazonTag(untouched, autoLitter), untouched);
  }
});

test('built Amazon URLs are well formed and use the expected page tracking ID', async (t) => {
  const expected = await readExpectedTags();
  const links = new Map([...validTags].map(tag => [tag, 0]));
  const pages = new Map([...validTags].map(tag => [tag, 0]));
  const exceptions = new Set();
  const violations = [];
  let blogPages = 0;

  function check(href, file, expectedTags) {
    const url = URL.parse(href, 'https://www.pawandsage.com');
    if (url && /(^|\.)(?:amzn\.to|amazon\.(?!com$)[a-z.]+)$/i.test(url.hostname)) {
      exceptions.add(`${file}: ${href}`);
      return;
    }
    const candidate = /(?:^|\/\/)(?:[\w-]+\.)*amazon\.com(?=[/:?#]|$)/i.test(href)
      || (url && /(^|\.)amazon\.com$/i.test(url.hostname));
    if (!candidate) return;
    const tags = url ? [...url.searchParams].filter(([key]) => key.toLowerCase() === 'tag') : [];
    const detail = `${file}: ${href}`;
    if (!/^https:\/\/(?:[\w-]+\.)*amazon\.com\//i.test(href)
      || /[\s\\]|%(?![\da-f]{2})/i.test(href)
      || !url || !/\/(?:dp|gp\/product)\/[a-z\d]{10}(?:\/|$)/i.test(url.pathname)) {
      violations.push(`Malformed Amazon product URL in ${detail}`);
    }
    if (tags.length !== 1 || tags[0][0] !== 'tag' || !validTags.has(tags[0][1])) {
      violations.push(`Expected one valid tag in ${detail}`);
      return;
    }
    const tag = tags[0][1];
    if (!expectedTags.includes(tag)) violations.push(`Expected ${expectedTags.join(' or ')} in ${detail}`);
    links.set(tag, links.get(tag) + 1);
  }

  const entries = await readdir('dist', { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
    const file = join(entry.parentPath, entry.name);
    const route = relative('dist', file).split(sep).join('/');
    const slug = /^blog\/([^/]+)\/index\.html$/.exec(route)?.[1];
    let expectedTags = toolPages.has(route) ? [fallback, autoLitter] : [fallback];
    if (route === 'guides/is-it-safe-for-cats/index.html') expectedTags = [care];
    if (slug) {
      const tag = expected.get(slug);
      assert.ok(tag, `Unmapped blog slug: ${slug}`);
      expectedTags = [tag];
      pages.set(tag, pages.get(tag) + 1);
      blogPages++;
    }
    const html = await readFile(file, 'utf8');
    if (!/amazon\.|amzn\.to/i.test(html)) continue;
    for (const href of htmlUrls(parse(html))) check(href, route, expectedTags);
  }

  for (const file of ['llms.txt', 'llms-full.txt']) {
    const content = await readFile(join('dist', file), 'utf8');
    for (const [href] of content.matchAll(/https?:\/\/[^\s<>"\]]+/g)) {
      check(href.replace(/[.,)]$/, ''), file, [fallback]);
    }
  }

  assert.equal(blogPages, (await readdir('src/content/blog')).filter(name => /\.mdx?$/.test(name)).length);
  assert.deepEqual(violations, []);
  t.diagnostic('Tracking ID | Amazon URLs (HTML links, JSON-LD and llms text) | Blog pages');
  for (const tag of validTags) t.diagnostic(`${tag} | ${links.get(tag)} | ${pages.get(tag)}`);
  t.diagnostic(exceptions.size ? [...exceptions].join('\n') : 'No amzn.to or non-US Amazon links found.');
});

test('the standalone safety guide maps to the care tag', () => {
  assert.equal(getAmazonTagForPath('/guides/is-it-safe-for-cats'), care);
});
