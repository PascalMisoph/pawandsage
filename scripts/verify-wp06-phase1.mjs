import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import { isCommissionDisclosure, isHiddenDisclosure } from '../src/lib/affiliate-disclosure.mjs';
import {
  affiliateNetworkForUrl, buildSubId, inspectLegacyAffiliate, legacyItemListHref, recordSubId, SUB_ID_PATTERN,
} from '../src/lib/affiliate-links.mjs';
import { isUrgentHealthPost } from '../src/lib/funnels.mjs';
import { getMerchant } from '../src/lib/merchants.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DIST = join(ROOT, 'dist');
const INVENTORY = '/workspace/pawandsage-ops/keyword-map-2026-12-16/sitemap-urls.txt';
const [baselineFlag, baselineDir, ...extraArgs] = process.argv.slice(2);
assert.ok(!baselineFlag || (baselineFlag === '--baseline' && baselineDir && !extraArgs.length),
  'Usage: node scripts/verify-wp06-phase1.mjs [--baseline /path/to/baseline-dist]');
const baseline = baselineDir ? resolve(baselineDir) : null;

const expected = readFileSync(INVENTORY, 'utf8').trimEnd().split(/\r?\n/);
const actual = Array.from(readFileSync(join(DIST, 'sitemap-0.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1]);
const missing = expected.filter(url => !actual.includes(url));
const added = actual.filter(url => !expected.includes(url));
assert.equal(new Set(expected).size, 206, 'The saved inventory must have 206 distinct URLs');
assert.equal(actual.length, new Set(actual).size, 'The built sitemap has duplicate URLs');
assert.deepEqual({ count: actual.length, missing, added }, { count: 206, missing: [], added: [] });
console.log('Sitemap: 206 exact URLs, 0 missing and 0 added.');

const routeByFile = new Map(expected.map(url => {
  const canonical = new URL(url);
  return [join(canonical.pathname.slice(1), 'index.html'), canonical.href];
}));
const heatstroke = 'heatstroke-in-cats';
const URGENT_ACTION = /\b(?:(?:call|contact|consult|ask|talk to|check with|reach|seek|see|visit|tell|take)\b.{0,75}\b(?:vet(?:erinarian)?|emergency clinic|poison control)|(?:vet-call signals|needs? a vet|prompt vet visit|vet check|rule out a medical problem)|\bhave\b.{0,80}\bchecked by your vet)\b/i;
const SKIP_TAGS = new Set(['script', 'style', 'template', 'noscript']);
const NOTICE_TAGS = new Set(['p', 'small', 'span', 'figcaption']);
const subIds = new Map();
const gaps = [];
const unrecognizedLinks = [];
const failures = [];
const merchantCounts = new Map();

const children = node => node.childNodes ?? [];
const attrs = node => Object.fromEntries((node.attrs ?? []).map(({ name, value }) => [name, value]));
const classes = attributes => (attributes.class ?? '').split(/\s+/);
const text = node => node.value ?? children(node).map(text).join('');
const clean = value => value.replace(/\s+/g, ' ').trim();

function* walk(node) {
  yield node;
  for (const child of children(node)) yield* walk(child);
}

function hidden(attributes, sticky = false) {
  return isHiddenDisclosure({
    hidden: sticky ? undefined : attributes.hidden,
    ariaHidden: attributes['aria-hidden'],
    classes: classes(attributes),
    style: attributes.style,
  });
}

function visibleText(node) {
  if (SKIP_TAGS.has(node.tagName) || hidden(attrs(node))) return '';
  return node.value ?? children(node).map(visibleText).join('');
}

function findCanonical(nodes) {
  return nodes.filter(node => node.tagName === 'link' && attrs(node).rel === 'canonical').map(node => attrs(node).href);
}

function checkAnalytics(nodes) {
  for (const [name, attribute, value] of [
    ['google-site-verification', 'content', 'vojFvLUW3NcjO5FdjCejc-0X-g6SbuJtPVZ-RXw-3kQ'],
    ['ahrefs-site-verification', 'content', 'a1d136da9b21225796f7b0bd26c52ee9f410b80c8f4573f1cbf8ee982a21655c'],
    ['impact-site-verification', 'value', 'e41be454-7726-4afb-80ba-b30f12435379'],
  ]) {
    assert.ok(nodes.some(node => node.tagName === 'meta' && attrs(node).name === name && attrs(node)[attribute] === value), name);
  }
  const scripts = nodes.filter(node => node.tagName === 'script');
  assert.ok(scripts.some(node => /gtag\(['"]config['"],\s*['"]G-DSMFYSN9P6['"]/.test(text(node))), 'GA4 config');
  assert.ok(scripts.some(node => text(node).includes('www.googletagmanager.com/gtag/js?id=G-DSMFYSN9P6')), 'GA4 script URL');
  assert.ok(scripts.some(node => {
    const a = attrs(node);
    return a.src === 'https://cloud.umami.is/script.js' && a['data-domains'] === 'www.pawandsage.com'
      && a['data-website-id'] === '8c9f1838-9f01-4fe0-ad14-077443c97ca5';
  }), 'Umami script and website ID');
}

function checkAffiliate(node, a, network, state, scope) {
  const event = field => a[`data-umami-event-${field}`];
  const key = event('merchant');
  const merchant = getMerchant(key);
  const legacy = inspectLegacyAffiliate(a.href);
  const details = `${state.file} ${event('position') ?? '(untracked)'}`;
  const report = message => failures.push(`${details}: ${message}`);
  state.affiliateCount++;
  if (!state.hasDisclosure && !scope?.hasDisclosure && state.affiliateCount === 1) report('First affiliate link precedes a visible disclosure');
  if (scope && !scope.hasDisclosure) report(`Affiliate link precedes the ${scope.label} disclosure`);
  if (state.urgent && !state.action) report('Affiliate link precedes urgent action guidance');
  if (!merchant?.active || network !== merchant.network
    || (['amazon', 'awin'].includes(network) && legacy?.merchantKey !== key)) {
    unrecognizedLinks.push({ page: state.file, href: a.href, network, merchant: key });
    report(`Unrecognized or ineligible affiliate link ${a.href}`);
    return;
  }
  merchantCounts.set(key, (merchantCounts.get(key) ?? 0) + 1);
  if (a['data-umami-event'] !== 'affiliate-click' || event('network') !== merchant.network
    || !event('article') || !event('position') || !event('offer-key') || event('page') !== state.pagePath) {
    report('Missing or incorrect Umami attribution');
  }
  if (a.target !== '_blank' || !['sponsored', 'nofollow', 'noopener'].every(token => a.rel?.split(/\s+/).includes(token))) {
    report('Missing required rel or target attributes');
  }
  const tag = node.sourceCodeLocation?.startTag;
  if (tag && state.duplicateOffsets.some(offset => offset >= tag.startOffset && offset < tag.endOffset)) {
    report('Duplicate anchor attributes');
  }

  const ref = event('subid');
  const context = {
    pageSlug: event('article'),
    position: event('position'),
    productKey: event('product-key'),
    offerKey: event('offer-key'),
  };
  if (!SUB_ID_PATTERN.test(ref) || ref !== buildSubId(context, merchant.template?.subIdMax)) {
    report(`Invalid or non-deterministic Sub-ID ${ref}`);
  } else {
    try {
      recordSubId(subIds, ref, context);
    } catch (error) {
      report(error.message);
    }
  }
  if (network === 'awin') {
    const url = new URL(a.href);
    const params = [...url.searchParams.keys()];
    if (url.searchParams.getAll('clickref').length !== 1 || url.searchParams.get('clickref') !== ref
      || params.indexOf('clickref') > params.indexOf('ued') || key === 'awin') {
      report('Awin must have one matching clickref before ued and a registry merchant key');
    }
  }
}

function scan(node, state, scope = null, visible = true, inProse = false) {
  const tag = node.tagName;
  if (SKIP_TAGS.has(tag)) return;
  const a = attrs(node);
  const names = classes(a);
  const sticky = a.id === 'sticky-cta';
  const funnel = names.includes('funnel-box');
  if (state.urgent && (sticky || funnel)) failures.push(`${state.file}: Urgent guide contains a funnel or sticky recommendation`);
  const label = sticky ? 'sticky CTA' : funnel ? 'funnel' : a['data-offer-disclosure'] === 'local' ? 'local offer block' : null;
  if (label) scope = { label, sticky, hasDisclosure: false };
  // The sticky card's button and disclosure become visible together on scroll.
  visible = visible && !hidden(a, sticky);
  inProse = inProse || names.includes('prose');

  if ('data-affiliate-gap' in a) gaps.push({ page: state.file, offer: a['data-affiliate-gap'] });
  if (tag === 'a') {
    const network = affiliateNetworkForUrl(a.href);
    if (network || a['data-umami-event'] === 'affiliate-click') checkAffiliate(node, a, network, state, scope);
  }
  for (const child of children(node)) scan(child, state, scope, visible, inProse);
  if (!visible) return;
  if (state.urgent && !state.action && inProse && ['p', 'li'].includes(tag)) {
    const copy = clean(visibleText(node));
    state.action = state.slug === heatstroke
      ? /call your veterinarian or an emergency clinic right away/i.test(copy)
      : URGENT_ACTION.test(copy);
  }
  // Check notice text at the end of the element so it cannot cover an earlier link inside it.
  if ((NOTICE_TAGS.has(tag) || names.includes('disclosure')) && isCommissionDisclosure(visibleText(node))) {
    if (state.urgent && !state.action && !state.hasDisclosure) failures.push(`${state.file}: Disclosure precedes urgent action guidance`);
    if (scope) scope.hasDisclosure = true;
    if (!scope?.sticky) state.hasDisclosure = true;
  }
}

function outboundSignature(nodes) {
  return nodes.flatMap(node => {
    const a = attrs(node);
    const affiliate = a['data-umami-event'] === 'affiliate-click' || affiliateNetworkForUrl(a.href);
    if (node.tagName !== 'a' || (!affiliate && a['data-umami-event'] !== 'funnel-click')) return [];
    return [{
      href: affiliate ? legacyItemListHref(a.href) ?? a.href : a.href,
      position: a['data-umami-event-position'],
      product: a['data-umami-event-product'],
      text: clean(text(node)),
    }];
  });
}

function itemLists(nodes) {
  return nodes.filter(node => node.tagName === 'script' && attrs(node).type === 'application/ld+json')
    .map(node => JSON.parse(text(node))).filter(schema => schema['@type'] === 'ItemList');
}

const htmlFiles = readdirSync(DIST, { recursive: true }).filter(file => file.endsWith('.html')).sort();
for (const file of routeByFile.keys()) assert.ok(htmlFiles.includes(file), `Missing rendered page ${file}`);
if (baseline) {
  assert.deepEqual(htmlFiles, readdirSync(baseline, { recursive: true }).filter(file => file.endsWith('.html')).sort());
}
let affiliatePages = 0;
let urgentPages = 0;
for (const file of htmlFiles) {
  const duplicateOffsets = [];
  const root = parse(readFileSync(join(DIST, file), 'utf8'), {
    sourceCodeLocationInfo: true,
    onParseError: error => { if (error.code === 'duplicate-attribute') duplicateOffsets.push(error.startOffset); },
  });
  const nodes = [...walk(root)];
  if (file === 'index.html') checkAnalytics(nodes);
  const canonical = findCanonical(nodes);
  if (routeByFile.has(file)) assert.deepEqual(canonical, [routeByFile.get(file)], `${file} canonical`);
  const pagePath = new URL(canonical[0] ?? '/', expected[0]).pathname;
  const slug = pagePath.startsWith('/blog/') ? pagePath.slice('/blog/'.length) : null;
  const state = {
    file, pagePath, slug, urgent: isUrgentHealthPost(slug), duplicateOffsets,
    affiliateCount: 0, hasDisclosure: false, action: false,
  };
  scan(root, state);
  if (state.affiliateCount) affiliatePages++;
  if (state.urgent) urgentPages++;
  if (slug === heatstroke && (!state.action || !state.affiliateCount)) failures.push(`${file}: Missing urgent action or prevention links`);

  const structuredLists = itemLists(nodes);
  for (const item of structuredLists.flatMap(list => list.itemListElement)) {
    if (item.url && new URL(item.url).searchParams.has('clickref')) failures.push(`${file}: Awin clickref in ItemList`);
  }
  if (baseline) {
    const original = [...walk(parse(readFileSync(join(baseline, file), 'utf8')))];
    assert.deepEqual(canonical, findCanonical(original), `${file} baseline canonical`);
    assert.deepEqual(outboundSignature(nodes), outboundSignature(original), `${file} outbound destinations and placements`);
    assert.deepEqual(structuredLists, itemLists(original), `${file} baseline ItemList`);
  }
}

const reportDir = join(ROOT, '.astro');
mkdirSync(reportDir, { recursive: true });
const joins = [...subIds].sort(([first], [second]) => first.localeCompare(second));
writeFileSync(join(reportDir, 'wp06-subids.json'), JSON.stringify(Object.fromEntries(joins.map(([id, value]) => [id, JSON.parse(value)])), null, 2) + '\n');
writeFileSync(join(reportDir, 'wp06-affiliate-gaps.json'), JSON.stringify({ gaps, unrecognizedLinks }, null, 2) + '\n');
assert.ok(!failures.length, `${failures.length} affiliate verification failure(s)\n${failures.slice(0, 30).join('\n')}`);
assert.ok(affiliatePages && ['amazon', 'tuft-and-paw', 'prettylitter'].every(key => merchantCounts.has(key)), 'Expected live affiliate placements');
console.log('All 5 homepage verification and analytics tags present.');
console.log(`Disclosure order: ${htmlFiles.length} HTML pages scanned, ${affiliatePages} affiliate pages and ${urgentPages} urgent guides, 0 regressions.`);
console.log(`Attribution: ${[...merchantCounts].map(([key, count]) => `${key} ${count}`).join(', ')}. ${subIds.size} Sub-IDs, 0 collisions.`);
console.log(`Build reports: .astro/wp06-subids.json and .astro/wp06-affiliate-gaps.json (${gaps.length} gaps, ${unrecognizedLinks.length} unknown links).`);
if (baseline) console.log('Baseline parity: all canonicals, outbound affiliate and funnel placements, and ItemList data match.');
execFileSync(process.execPath, ['scripts/check-promos.mjs'], { cwd: ROOT, stdio: 'inherit' });
