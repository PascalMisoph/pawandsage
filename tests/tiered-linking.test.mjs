// Tiered internal linking on the built site (rules: src/lib/link-tiers.mjs, tiers: src/lib/link-tiers.json).
// Site navigation is exempt: header, footer, breadcrumbs and the category label above article titles.
// Every other link on a page counts as editorial: article text, funnel boxes, sticky CTA,
// "Read next", topic cluster (with previous/next), tables, listings and tool pages.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { parse } from 'parse5';
import registry from '../src/lib/link-tiers.json' with { type: 'json' };
import { canLink, isSafetyException, normalizePath, tierOf } from '../src/lib/link-tiers.mjs';
import { FUNNEL_MAP } from '../src/lib/funnels.mjs';

const origin = 'https://www.pawandsage.com';
const hosts = new Set(['www.pawandsage.com', 'pawandsage.com']);

const attribute = (node, name) => node.attrs?.find((attr) => attr.name === name)?.value;
const textOf = (node) => node.nodeName === '#text' ? node.value : (node.childNodes ?? []).map(textOf).join('');

function regionOf(ancestors, node) {
  const classes = new Set([...ancestors, node].flatMap((item) => (attribute(item, 'class') ?? '').split(/\s+/)));
  if (ancestors.some((item) => attribute(item, 'data-site-header') !== undefined)) return 'chrome';
  // Safety cards have their own <footer> inside <main>; only the site footer is navigation.
  if (ancestors.some(({ tagName }) => tagName === 'footer') && !ancestors.some(({ tagName }) => tagName === 'main')) return 'chrome';
  if (classes.has('breadcrumbs') || classes.has('post-category')) return 'chrome';
  if (classes.has('related-posts')) return 'related-posts';
  if (classes.has('cluster-map')) return 'cluster-map';
  if (classes.has('sticky-cta')) return 'sticky-cta';
  if (classes.has('funnel-box') || classes.has('related-comparisons')) return 'funnel';
  return classes.has('prose') ? 'body' : 'other';
}

function readPage(file) {
  const path = normalizePath(file.slice('dist'.length).replace(/index\.html$/, '').replace(/\.html$/, ''));
  const page = { path, ids: new Set(), links: [], noindex: false };
  (function visit(node, ancestors) {
    const id = attribute(node, 'id');
    if (id) page.ids.add(id);
    if (node.tagName === 'meta' && attribute(node, 'name') === 'robots') page.noindex = /noindex/i.test(attribute(node, 'content') ?? '');
    const href = node.tagName === 'a' ? attribute(node, 'href') : undefined;
    const url = href === undefined ? null : URL.parse(href, `${origin}${path}`);
    if (url && hosts.has(url.hostname)) {
      page.links.push({ href, to: normalizePath(url.href), hash: decodeURIComponent(url.hash.slice(1)), region: regionOf(ancestors, node), text: textOf(node).replace(/\s+/g, ' ').trim() });
    }
    const chain = node.tagName ? [...ancestors, node] : ancestors;
    for (const child of node.childNodes ?? []) visit(child, chain);
  })(parse(readFileSync(file, 'utf8')), []);
  return page;
}

const pages = new Map(readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.html'))
  .map((entry) => readPage(join(entry.parentPath, entry.name)))
  .map((page) => [page.path, page]));
const allLinks = [...pages.values()].flatMap(({ path, links }) => links.map((link) => ({ from: path, ...link })));
// Links to files (such as the market report's JSON download) are checked for breakage but have no tier.
const editorial = allLinks.filter(({ region, from, to }) => region !== 'chrome' && from !== to && pages.has(to));
// The allowlisted safety links count only in article text, never in a component.
const isSafety = ({ from, href, text, region }) => region === 'body' && isSafetyException(from, href, text);
const show = ({ from, href, region, text }) => `${from} → ${href} "${text}" (${region})`;
const sitemap = [...readFileSync('dist/sitemap-0.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => normalizePath(url));
const isFile = (path) => existsSync(path) && statSync(path).isFile();

test('no internal link is broken, including fragments', (t) => {
  const broken = allLinks.filter(({ to, hash }) => {
    const target = pages.get(to);
    return target ? hash && hash !== 'top' && !target.ids.has(hash) : !isFile(join('dist', to));
  });
  assert.ok(allLinks.length > 0);
  assert.deepEqual(broken.map(show), []);
  t.diagnostic(`${allLinks.length} internal links on ${pages.size} pages, 0 broken`);
});

test('no internal link points to a redirect source', (t) => {
  const sources = new Set(JSON.parse(readFileSync('vercel.json', 'utf8')).redirects.map(({ source }) => source));
  assert.ok(sources.size > 0);
  assert.deepEqual(allLinks.filter(({ to }) => sources.has(to)).map(show), []);
  t.diagnostic(`${sources.size} redirect sources, 0 links to them`);
});

test('each safety exception matches exactly one link in article text and is needed', (t) => {
  const { safetyExceptions } = registry;
  // The approved list is closed: changing its size must be a deliberate edit here too.
  assert.equal(safetyExceptions.length, 15);
  assert.equal(new Set(safetyExceptions.map(({ source, target }) => `${source} → ${target}`)).size, safetyExceptions.length, 'duplicate entries');
  for (const { source, target, anchor } of safetyExceptions) {
    const label = `${source} → ${target} "${anchor}"`;
    const uses = editorial.filter((link) => isSafety(link) && link.from === source && link.to + (link.hash && `#${link.hash}`) === target);
    assert.equal(uses.length, 1, `${label} is used ${uses.length} times`);
    assert.equal(canLink(source, target), false, `${label} is allowed without an exception`);
    assert.equal(canLink(source, target, anchor), true, label);
  }
  assert.equal(editorial.filter(isSafety).length, safetyExceptions.length);
  t.diagnostic(`${safetyExceptions.length} safety exceptions, each present once`);
});

test('editorial links never point down a tier, except the safety exceptions', (t) => {
  const rank = { T1: 1, T2: 2, T3: 3 };
  const tiered = editorial.filter(({ from, to }) => rank[tierOf(from)] && rank[tierOf(to)]);
  // Guard against markup changes that would hide a whole block from this test.
  for (const region of ['body', 'funnel', 'sticky-cta', 'related-posts', 'cluster-map', 'other']) {
    assert.ok(tiered.some((link) => link.region === region), `no ${region} links found`);
  }
  const down = tiered.filter(({ from, to }) => rank[tierOf(from)] < rank[tierOf(to)]);
  assert.deepEqual(down.filter((link) => !isSafety(link)).map(show), []);
  t.diagnostic(`${tiered.length} editorial links between tiered pages, 0 downward besides ${down.length} safety exceptions`);
});

test('editorial links follow canLink, and only whitelisted or safety links reach noindex posts', (t) => {
  assert.deepEqual(editorial.filter((link) => !canLink(link.from, link.to) && !isSafety(link)).map(show), []);
  const toNoindex = editorial.filter(({ from, to }) => tierOf(to) === 'noindex' && tierOf(from) !== 'noindex');
  const kept = toNoindex.filter((link) => !isSafety(link));
  for (const { from, to } of kept) {
    assert.ok(registry.noindexTargetWhitelist[to]?.includes(tierOf(from)), `${from} → ${to}`);
  }
  t.diagnostic(`links from indexable pages to noindex posts: ${kept.length} whitelisted, ${toNoindex.length - kept.length} safety exceptions`);
});

test('every T3 page links up to T2 and every T2 page links up to T1', () => {
  const missing = Object.entries({ T3: 'T2', T2: 'T1' }).flatMap(([tier, target]) =>
    Object.keys(registry.tiers).filter((path) => registry.tiers[path] === tier &&
      !editorial.some(({ from, to }) => from === path && tierOf(to) === target)));
  assert.deepEqual(missing, []);
});

test('every sitemap URL has a tier and the registry matches the built site', () => {
  assert.deepEqual(sitemap.filter((path) => !Object.hasOwn(registry.tiers, path)), [], 'sitemap URLs without a tier');
  assert.deepEqual(Object.keys(registry.tiers).filter((path) => !sitemap.includes(path)), [], 'tiers for URLs outside the sitemap');
  const noindexPages = [...pages.values()].filter(({ noindex }) => noindex).map(({ path }) => path);
  assert.deepEqual(noindexPages.sort(), [...registry.noindex, ...registry.untiered].sort());
});

test('"Read next" picks exist, follow the tiers and cover every tiered article', () => {
  const articles = Object.keys(registry.tiers).filter((path) => path.startsWith('/blog/'));
  assert.deepEqual(Object.keys(registry.related).sort(), articles.sort());
  for (const [path, related] of Object.entries(registry.related)) {
    assert.ok(related.length >= 1 && related.length <= 3 && new Set(related).size === related.length, path);
    for (const target of related) assert.ok(target !== path && canLink(path, target) && pages.has(target), `${path} → ${target}`);
    const rendered = pages.get(path).links.filter(({ region }) => region === 'related-posts').map(({ to }) => to);
    assert.deepEqual(rendered, related, path);
  }
});

test('canLink allows links up and sideways, blocks links down, and rejects unknown paths', () => {
  const [t1, t2, t3] = ['/blog/best-cat-litter', '/compare', '/guides/litter-box'];
  const [fleas, noindex] = ['/blog/get-rid-of-fleas-on-cats', '/blog/black-friday-cat-deals'];
  for (const [from, to, allowed] of [
    [t1, t1, true], [t1, t2, false], [t1, t3, false],
    [t2, t1, true], [t2, t2, true], [t2, t3, false],
    [t3, t1, true], [t3, t2, true], [t3, t3, true],
    [t1, '/how-we-pick', true], ['/', t3, true],
    [t1, fleas, false], [t2, fleas, false], [t3, fleas, true], [t3, noindex, false], ['/', noindex, false],
    [noindex, t1, true], [noindex, t3, true],
    [t2, `${origin}${t3}/?ref=x#odor`, false],
  ]) {
    assert.equal(canLink(from, to), allowed, `${from} → ${to}`);
  }
  // A safety exception needs the exact source, target with #fragment, and anchor text.
  const [cooling, heatstroke, signs] = ['/blog/best-cooling-products-for-cats', '/blog/keep-cats-cool-without-ac#heatstroke', 'warning signs of heatstroke'];
  assert.equal(canLink(cooling, heatstroke, signs), true);
  for (const [from, to, anchor] of [
    [cooling, heatstroke], [cooling, heatstroke, 'heatstroke'], [t1, heatstroke, signs],
    [cooling, '/blog/keep-cats-cool-without-ac', signs], [cooling, '/blog/keep-cats-cool-without-ac#other', signs],
  ]) {
    assert.equal(canLink(from, to, anchor), false, `${from} → ${to} "${anchor}"`);
  }
  assert.throws(() => canLink('/blog/not-in-the-registry', t1), /No link tier/);
  for (const [slug, target] of Object.entries(FUNNEL_MAP)) assert.ok(canLink(`/blog/${slug}`, `/blog/${target}`), slug);
});
