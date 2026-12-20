import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import litterBoxData from '../src/data/products/automatic-litter-boxes.json' with { type: 'json' };
import { createLitterBoxCatalog, getEditorialLitterBox, listEditorialLitterBoxes } from '../src/data/products/index.mjs';
import { affiliateAnchorProps, SUB_ID_PATTERN } from '../src/lib/affiliate-links.mjs';
import { FINDER_SORT_LABELS, matchLitterBoxes } from '../src/lib/litter-box-finder.mjs';
import { merchants, validateRegistry } from '../src/lib/merchants.mjs';

const products = listEditorialLitterBoxes();
const slugs = results => results.map(({ product }) => product.slug);
const confirmed = results => slugs(results.filter(result => result.status === 'confirmed'));
const resultFor = (slug, criteria) => matchLitterBoxes([getEditorialLitterBox(slug)], criteria)[0];

test('orders statuses before preferences and breaks ties by slug regardless of input order', () => {
  const reversed = [...products].reverse();
  const fixture = getEditorialLitterBox('litter-robot-4');
  const tied = [{ ...fixture, slug: 'z-box' }, { ...fixture, slug: 'a-box' }];
  for (const sort of Object.keys(FINDER_SORT_LABELS)) {
    const criteria = Object.freeze({ cats: 3, sort });
    const results = matchLitterBoxes(products, criteria);
    assert.equal(JSON.stringify(matchLitterBoxes(reversed, criteria)), JSON.stringify(results));
    assert.deepEqual(results.map(result => result.status), [
      'confirmed', 'confirmed', 'uncertain', 'uncertain', 'uncertain', 'uncertain', 'uncertain', 'excluded',
    ]);
    assert.deepEqual(slugs(matchLitterBoxes(tied, criteria)), ['a-box', 'z-box']);
  }
});

test('sorts by verified prices, household capacities, drawer liters, and documented features', () => {
  const sortBy = sort => slugs(matchLitterBoxes(products, { sort }));
  assert.deepEqual(sortBy('price').slice(0, 3), ['catlink-scooper-open-x', 'neakasa-m1-plus', 'litter-robot-evo']);
  assert.deepEqual(sortBy('price').slice(-2), ['petkit-puramax-2', 'petsafe-scoopfree-crystal-classic']);
  assert.deepEqual(sortBy('capacity').slice(0, 3), ['litter-robot-5', 'litter-robot-4', 'litter-robot-evo']);
  assert.deepEqual(sortBy('drawer').slice(0, 4), ['catlink-scooper-open-x', 'neakasa-m1-plus', 'petlibro-luma', 'petkit-puramax-2']);
  assert.deepEqual(sortBy('features').slice(0, 5), ['litter-robot-4', 'litter-robot-5', 'litter-robot-evo', 'petkit-puramax-2', 'petlibro-luma']);
});

test('checks household capacity separately from recognition and one-cat drawer claims', () => {
  const cats = count => matchLitterBoxes(products, { cats: count });
  assert.deepEqual(confirmed(cats(2)), ['litter-robot-4', 'litter-robot-5', 'litter-robot-evo']);
  assert.deepEqual(confirmed(cats(3)), ['litter-robot-4', 'litter-robot-5']);
  assert.deepEqual(confirmed(cats(4)), ['litter-robot-4', 'litter-robot-5']);
  assert.deepEqual(confirmed(cats(5)), ['litter-robot-5']);
  assert.match(resultFor('litter-robot-evo', { cats: 3 }).reasons[0], /up to 2 cats.*You entered 3/);
  for (const count of [3, 10, 11]) {
    const luma = resultFor('petlibro-luma', { cats: count });
    assert.equal(luma.status, 'uncertain');
    assert.deepEqual(luma.missingFields, ['specs.suitability.value.maxRecommendedCats']);
    assert.match(luma.warnings[0], /10 recognition profiles/);
  }
  assert.equal(resultFor('catlink-scooper-open-x', { cats: 1 }).status, 'uncertain');
});

test('keeps strict under-$200 presets separate from inclusive custom budgets', () => {
  const criteria = { maxBudgetUsd: 200, budgetMode: 'under' };
  assert.deepEqual(confirmed(matchLitterBoxes(products, criteria)), ['catlink-scooper-open-x']);
  assert.match(resultFor('catlink-scooper-open-x', criteria).reasons[0], /\$199/);
  assert.deepEqual(resultFor('petsafe-scoopfree-crystal-classic', criteria).missingFields, ['costs.msrp']);

  const priceFixture = structuredClone(getEditorialLitterBox('catlink-scooper-open-x'));
  for (const [cents, underStatus, atMostStatus] of [
    [19999, 'confirmed', 'confirmed'], [20000, 'excluded', 'confirmed'], [20001, 'excluded', 'excluded'],
  ]) {
    priceFixture.costs.msrp.cents = cents;
    assert.equal(matchLitterBoxes([priceFixture], criteria)[0].status, underStatus);
    assert.equal(matchLitterBoxes([priceFixture], { maxBudgetUsd: 200 })[0].status, atMostStatus);
  }
});

test('checks both ends of a maker weight range, including when only one weight is supplied', () => {
  const robot = criteria => resultFor('litter-robot-4', criteria);
  assert.equal(robot({ lightestCatLb: 3, heaviestCatLb: 25 }).status, 'confirmed');
  const outsideLimits = robot({ lightestCatLb: 2.99, heaviestCatLb: 25.01 });
  assert.equal(outsideLimits.status, 'excluded');
  assert.equal(outsideLimits.reasons.length, 2);
  assert.match(outsideLimits.reasons[0], /2\.99 lb.*3 lb minimum/);
  assert.match(outsideLimits.reasons[1], /25\.01 lb.*25 lb recommended maximum/);
  assert.equal(robot({ lightestCatLb: 26 }).status, 'excluded');
  assert.equal(robot({ heaviestCatLb: 2.5 }).status, 'excluded');
  assert.equal(resultFor('petlibro-luma', { lightestCatLb: 2.2, heaviestCatLb: 22 }).status, 'confirmed');
});

test('honors inclusive age minimums and explicit older-than-six-month maker instructions', () => {
  for (const slug of ['petlibro-luma', 'petsafe-scoopfree-crystal-classic']) {
    assert.equal(resultFor(slug, { youngestCatMonths: 5.99 }).status, 'excluded');
    assert.equal(resultFor(slug, { youngestCatMonths: 6 }).status, 'confirmed');
  }
  for (const slug of ['catlink-scooper-open-x', 'petkit-puramax-2']) {
    const atSix = resultFor(slug, { youngestCatMonths: 6 });
    assert.equal(atSix.status, 'excluded');
    assert.match(atSix.reasons[0], /older than 6 months/);
    assert.equal(resultFor(slug, { youngestCatMonths: 6.01 }).status, 'confirmed');
  }
  const unknown = resultFor('litter-robot-4', { youngestCatMonths: 8 });
  assert.equal(unknown.status, 'uncertain');
  assert.deepEqual(unknown.missingFields, ['specs.catWeight.value.minAutoCycleAgeMonths']);
});

test('matches open-top and enclosed designs using the exact catalog classifications', () => {
  assert.deepEqual(confirmed(matchLitterBoxes(products, { entry: 'open-top' })), [
    'catlink-scooper-open-x', 'neakasa-m1-plus', 'petlibro-luma',
  ]);
  assert.deepEqual(confirmed(matchLitterBoxes(products, { entry: 'enclosed' })), [
    'litter-robot-4', 'litter-robot-5', 'litter-robot-evo', 'petkit-puramax-2',
  ]);
  assert.match(resultFor('petsafe-scoopfree-crystal-classic', { entry: 'open-top' }).reasons[0], /Rake design/);
});

test('matches named litter types and flags generic maker guidance for verification', () => {
  const clay = resultFor('petkit-puramax-2', { litter: 'clumping-clay' });
  assert.equal(clay.status, 'confirmed');
  assert.match(clay.reasons[0], /fine sifter/);
  const generic = resultFor('neakasa-m1-plus', { litter: 'clumping-clay' });
  assert.equal(generic.status, 'uncertain');
  assert.deepEqual(generic.missingFields, ['specs.compatibleLitter']);
  assert.match(generic.warnings[0], /Fast-clumping, scoopable litter/);
  assert.deepEqual(confirmed(matchLitterBoxes(products, { litter: 'silica-crystal' })), ['petsafe-scoopfree-crystal-classic']);
  assert.deepEqual(confirmed(matchLitterBoxes(products, { litter: 'plant-tofu' })), ['petkit-puramax-2', 'petlibro-luma']);
});

test('honors hard-floor requirements and verified body dimensions', () => {
  const luma = criteria => resultFor('petlibro-luma', criteria);
  assert.equal(luma({ floor: 'hard-floor', maxWidthIn: 23.3, maxDepthIn: 22.5 }).status, 'confirmed');
  const excluded = luma({ floor: 'carpet', maxWidthIn: 23, maxDepthIn: 22 });
  assert.equal(excluded.status, 'excluded');
  assert.match(excluded.reasons[0], /hard, level floor/);
  assert.match(excluded.reasons[1], /23\.3 in.*23 in limit/);
  assert.match(excluded.reasons[2], /22\.5 in.*22 in limit/);
  assert.match(excluded.warnings[0], /4 inches.*10\.9 inches/);
  assert.match(resultFor('litter-robot-4', { floor: 'carpet' }).warnings[0], /optional Carpet Tray/);
  assert.deepEqual(resultFor('neakasa-m1-plus', { maxWidthIn: 30 }).missingFields, ['specs.dimensions.value.widthIn']);
});

test('reports exactly the unknown active limits and gives verified failures precedence', () => {
  const criteria = {
    cats: 2, lightestCatLb: 3, heaviestCatLb: 15, youngestCatMonths: 6, litter: 'silica-crystal',
    floor: 'hard-floor', maxBudgetUsd: 200, maxWidthIn: 23, maxDepthIn: 25,
  };
  const slug = 'petsafe-scoopfree-crystal-classic';
  const result = resultFor(slug, criteria);
  assert.equal(result.status, 'uncertain');
  assert.deepEqual(result.missingFields, [
    'specs.suitability.value.maxRecommendedCats', 'specs.catWeight.value.minAutoCycleLb', 'specs.floor',
    'costs.msrp', 'specs.dimensions.value.widthIn', 'specs.dimensions.value.depthIn',
  ]);
  assert.deepEqual(resultFor(slug, {}).missingFields, []);
  assert.deepEqual(matchLitterBoxes(products, { entry: 'any', litter: 'any', floor: 'any' }), matchLitterBoxes(products, {}));
  const excluded = resultFor(slug, { ...criteria, heaviestCatLb: 16 });
  assert.equal(excluded.status, 'excluded');
  assert.deepEqual(excluded.missingFields, result.missingFields);
  assert.match(excluded.reasons[0], /16 lb.*15 lb recommended maximum/);
});

test('returns explanations for every model when there are zero confirmed matches', () => {
  const emptyFit = matchLitterBoxes(products, { heaviestCatLb: 34 });
  assert.equal(emptyFit.length, products.length);
  assert.ok(emptyFit.every(result => result.status === 'excluded' && result.reasons.length));
  const verifyPrice = matchLitterBoxes(products, { maxBudgetUsd: 100 });
  assert.deepEqual(confirmed(verifyPrice), []);
  assert.equal(verifyPrice.filter(result => result.status === 'uncertain').length, 2);
  assert.deepEqual(matchLitterBoxes([], {}), []);
});

const neakasa = 'neakasa-m1-plus';
const finderContext = {
  pageSlug: 'tools/automatic-litter-box-finder',
  pagePath: '/tools/automatic-litter-box-finder',
  position: `finder-${neakasa}`,
};
const enabled = validateRegistry({ ...merchants, neakasa: { ...merchants.neakasa, active: true } });

test('has no runtime imports and returns byte-identical results across changes to commerce inputs', () => {
  const source = readFileSync(new URL('../src/lib/litter-box-finder.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source.replace(/\/\*[\s\S]*?\*\//g, ''), /(^\s*import\b|\b(?:import|require)\s*\(|\bfrom\s+['"])/m);

  const asBytes = catalog => JSON.stringify([
    {}, { cats: 3, sort: 'capacity' }, { maxBudgetUsd: 200, budgetMode: 'under', sort: 'price' },
    { entry: 'open-top', heaviestCatLb: 15, sort: 'features' }, { youngestCatMonths: 5, sort: 'drawer' },
  ].map(criteria => matchLitterBoxes(catalog.listEditorialLitterBoxes(), criteria)));
  const enabledCatalog = createLitterBoxCatalog(litterBoxData, enabled);
  const reversedOffers = litterBoxData.map(product => ({ ...product, offers: [...product.offers].reverse() }));
  const removedOffers = litterBoxData.map(product => ({ ...product, offers: [] }));
  const retracked = validateRegistry({ ...enabled, neakasa: { ...enabled.neakasa, advertiserId: '12345' } });
  const variants = [
    createLitterBoxCatalog(litterBoxData),
    createLitterBoxCatalog(litterBoxData, retracked),
    createLitterBoxCatalog(reversedOffers, enabled),
    createLitterBoxCatalog(removedOffers, enabled),
  ];
  const links = catalog => catalog.resolveLitterBoxOffers(neakasa, finderContext).map(link => link.href);
  for (const catalog of variants) {
    assert.notDeepEqual(links(catalog), links(enabledCatalog));
    assert.equal(asBytes(catalog), asBytes(enabledCatalog));
  }
});

test('uses the nested finder tracking slug for Awin clickref and shared Umami attributes', () => {
  const catalog = createLitterBoxCatalog(litterBoxData, enabled);
  const [awin, amazon] = catalog.resolveLitterBoxOffers(neakasa, finderContext).map(link => affiliateAnchorProps(link));
  assert.match(awin['data-umami-event-subid'], SUB_ID_PATTERN);
  assert.equal(new URL(awin.href).searchParams.get('clickref'), awin['data-umami-event-subid']);
  assert.equal(awin['data-umami-event-article'], finderContext.pageSlug);
  assert.equal(awin['data-umami-event-page'], finderContext.pagePath);
  assert.equal(awin['data-umami-event-position'], finderContext.position);
  assert.equal(awin['data-umami-event-merchant'], 'neakasa');
  assert.equal(awin['data-umami-event-network'], 'awin');
  assert.equal(new URL(amazon.href).searchParams.has('clickref'), false);
  assert.equal(amazon['data-umami-event-network'], 'amazon');
});
