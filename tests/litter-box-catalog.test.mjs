import assert from 'node:assert/strict';
import test from 'node:test';
import litterBoxData from '../src/data/products/automatic-litter-boxes.json' with { type: 'json' };
import { createLitterBoxCatalog, getEditorialLitterBox, listEditorialLitterBoxes, resolveLitterBoxOffers } from '../src/data/products/index.mjs';
import { validateLitterBoxCatalog } from '../src/data/products/schema.mjs';
import { affiliateAnchorProps, buildSubId } from '../src/lib/affiliate-links.mjs';
import { merchants, validateRegistry } from '../src/lib/merchants.mjs';

const slugs = [
  'litter-robot-4', 'litter-robot-evo', 'litter-robot-5', 'neakasa-m1-plus',
  'petlibro-luma', 'catlink-scooper-open-x', 'petsafe-scoopfree-crystal-classic', 'petkit-puramax-2',
];
const context = {
  pageSlug: 'litter-robot-vs-neakasa-m1', pagePath: '/blog/litter-robot-vs-neakasa-m1', position: 'productcard-1',
};

function rejectsCatalog(change, path, message, registry = merchants) {
  const data = structuredClone(litterBoxData);
  change(data);
  assert.throws(() => validateLitterBoxCatalog(data, registry), error => {
    assert.ok(error.issues?.some(issue =>
      JSON.stringify(issue.path) === JSON.stringify(path) && message.test(issue.message)), error.message);
    return true;
  });
}

function withMerchants(changes) {
  const registry = structuredClone(merchants);
  for (const [key, fields] of Object.entries(changes)) Object.assign(registry[key], fields);
  return validateRegistry(registry);
}

test('loads the verified models in catalog order and returns only deeply frozen facts', () => {
  const facts = listEditorialLitterBoxes();
  assert.deepEqual(facts.map(box => box.slug), slugs);
  assert.deepEqual(facts, litterBoxData.map(product => product.facts));
  assert.ok(Object.isFrozen(facts));
  for (const box of facts) {
    assert.equal(getEditorialLitterBox(box.slug), box);
    assert.equal(box.testingStatus, 'research-based');
    assert.equal(Object.hasOwn(box, 'offers'), false);
    assert.equal(Object.hasOwn(box, 'testEvidence'), false);
  }
  assert.equal(getEditorialLitterBox('unknown-box'), undefined);
  assert.throws(() => { facts[0].specs.design.value = 'rake'; }, TypeError);
  assert.throws(() => { facts[0].specs.design.sourceKeys.push('fake'); }, TypeError);
  assert.throws(() => { facts[0].sources[0].url = 'https://example.com'; }, TypeError);
  assert.throws(() => { facts[0].costs.monthlyItems[0].packPrice.cents = 1; }, TypeError);
});

test('rejects program economics and ranking or priority overrides on products, facts and offers', () => {
  const levels = [[0], [0, 'facts'], [0, 'offers', 0]];
  const forbidden = [
    'commission', 'commissionRate', 'payout', 'revenue', 'epc', 'EPC', 'priority', 'priorityOverride',
    'priority-override', 'rankingOverride', 'ranking-override',
  ];
  for (const path of levels) {
    for (const key of forbidden) {
      rejectsCatalog(data => { path.reduce((value, part) => value[part], data)[key] = 100; }, path, new RegExp(key));
    }
  }
});

test('rejects other unknown keys, including in fact values, sources, prices and offer targets', () => {
  for (const path of [
    [0], [0, 'facts'], [0, 'facts', 'specs'], [0, 'facts', 'specs', 'design'],
    [0, 'facts', 'specs', 'dimensions', 'value'], [0, 'facts', 'sources', 0],
    [0, 'facts', 'costs', 'msrp'], [0, 'facts', 'costs', 'monthlyItems', 0],
    [0, 'facts', 'policies', 'returns', 'value'], [0, 'offers', 0], [0, 'offers', 0, 'target'],
  ]) {
    rejectsCatalog(data => { path.reduce((value, part) => value[part], data).unexpected = true; }, path, /unexpected/);
  }
});

test('requires a registered merchant, a compatible target and a supported market', () => {
  const offer = [0, 'offers', 0];
  rejectsCatalog(data => { data[0].offers[0].merchantKey = 'typo'; }, [...offer, 'merchantKey'], /Invalid option/);
  const noWhisker = { ...merchants };
  delete noWhisker.whisker;
  rejectsCatalog(() => {}, [...offer, 'merchantKey'], /Unknown merchant key whisker/, noWhisker);
  rejectsCatalog(data => { data[0].offers[0].target = { kind: 'asin', asin: 'B0B7835C46' }; }, [...offer, 'target', 'kind'], /Incompatible/);
  rejectsCatalog(data => { data[0].offers[0].merchantKey = 'amazon'; }, [...offer, 'target', 'kind'], /Incompatible/);
  rejectsCatalog(data => { data[0].offers[0].target.canonicalUrl = 'https://www.whisker.com.example/robot'; }, [...offer, 'target', 'canonicalUrl'], /Unapproved/);
  rejectsCatalog(data => { data[0].offers[0].target.canonicalUrl = 'https://www.whisker.com/'; }, [...offer, 'target', 'canonicalUrl'], /exact product/);
  rejectsCatalog(data => { data[0].offers[0].market = 'CA'; }, [...offer, 'market'], /Unsupported market/);
  rejectsCatalog(data => { data[0].offers[0].promoKey = 'unregistered-promo'; }, [...offer, 'promoKey'], /promotion/);
  rejectsCatalog(data => { data[0].offers[0].promoKey = 'furniture-and-accessories'; }, [...offer, 'promoKey'], /promotion/);
});

test('rejects duplicate slugs, offer keys, local source keys and targets shared across variants', () => {
  rejectsCatalog(data => { data[1].facts.slug = data[0].facts.slug; }, [1, 'facts', 'slug'], /Duplicate product slug/);
  rejectsCatalog(data => { data[1].offers[0].key = data[0].offers[0].key; }, [1, 'offers', 0, 'key'], /Duplicate offer key/);
  rejectsCatalog(data => { data[1].facts.sources.push(data[1].facts.sources[0]); },
    [1, 'facts', 'sources', litterBoxData[1].facts.sources.length, 'key'], /Duplicate source key/);
  rejectsCatalog(data => { data[1].offers[1].target = data[0].offers[1].target; }, [1, 'offers', 1, 'target', 'asin'], /Target already belongs/);
  rejectsCatalog(data => {
    data[0].offers[0].target.sku = 'SAME-SKU';
    data[1].offers[0].target.sku = 'SAME-SKU';
  }, [1, 'offers', 0, 'target', 'sku'], /Target already belongs/);
});

test('requires local, dated HTTPS sources for facts, price checks and running items', () => {
  const design = [0, 'facts', 'specs', 'design', 'sourceKeys'];
  rejectsCatalog(data => { delete data[0].facts.specs.design.sourceKeys; }, design, /Invalid input/);
  rejectsCatalog(data => { data[0].facts.specs.design.sourceKeys = []; }, design, /Too small/);
  rejectsCatalog(data => { data[0].facts.specs.design.sourceKeys = ['fake']; }, [...design, 0], /Unknown source key fake/);
  rejectsCatalog(data => { data[0].facts.policies.returns.sourceKeys = ['fake']; },
    [0, 'facts', 'policies', 'returns', 'sourceKeys', 0], /Unknown source key fake/);
  rejectsCatalog(data => { data[0].facts.costs.msrp.sourceKey = 'fake'; }, [0, 'facts', 'costs', 'msrp', 'sourceKey'], /Unknown source key fake/);
  rejectsCatalog(data => { data[0].facts.costs.extendedWarranty.price.sourceKey = 'fake'; },
    [0, 'facts', 'costs', 'extendedWarranty', 'price', 'sourceKey'], /Unknown source key fake/);
  rejectsCatalog(data => { data[0].facts.costs.monthlyItems[0].packPrice.sourceKey = 'fake'; },
    [0, 'facts', 'costs', 'monthlyItems', 0, 'packPrice', 'sourceKey'], /Unknown source key fake/);
  rejectsCatalog(data => { data[0].facts.costs.monthlyItems[0].sourceKeys = ['fake']; },
    [0, 'facts', 'costs', 'monthlyItems', 0, 'sourceKeys', 0], /Unknown source key fake/);
  rejectsCatalog(data => { data[0].facts.sources[0].url = 'http://www.whisker.com/'; }, [0, 'facts', 'sources', 0, 'url'], /https|URL/i);
  rejectsCatalog(data => { data[0].facts.sources[0].checkedOn = '2026-02-31'; }, [0, 'facts', 'sources', 0, 'checkedOn'], /Invalid ISO date/);
});

test('rejects unsupported hands-on claims and incoherent dates, weight ranges and drawer or cost claims', () => {
  const evidencePath = [0, 'facts', 'testEvidence'];
  rejectsCatalog(data => { data[0].facts.testingStatus = 'hands-on'; }, evidencePath, /dated test evidence/);
  rejectsCatalog(data => {
    data[0].facts.testingStatus = 'hands-on';
    data[0].facts.testEvidence = { testedOn: '2026-12-19', notesUrl: 'https://example.com/test-record' };
  }, [...evidencePath, 'testedOn'], /Test is after lastVerified/);
  rejectsCatalog(data => { data[0].facts.sources[0].checkedOn = '2026-12-19'; }, [0, 'facts', 'sources', 0, 'checkedOn'], /after lastVerified/);
  rejectsCatalog(data => { data[0].facts.costs.msrp.priceVerifiedOn = '2026-12-19'; }, [0, 'facts', 'costs', 'msrp', 'priceVerifiedOn'], /after the source check/);
  rejectsCatalog(data => { data[0].facts.specs.catWeight.value.minAutoCycleLb = 28; }, [0, 'facts', 'specs', 'catWeight', 'value', 'minAutoCycleLb'], /Minimum exceeds/);
  rejectsCatalog(data => {
    Object.assign(data[0].facts.specs.catWeight.value, { minSensorLb: 18, maxSensorLb: 10 });
  }, [0, 'facts', 'specs', 'catWeight', 'value', 'minSensorLb'], /Minimum exceeds/);
  rejectsCatalog(data => { data[0].facts.specs.wasteDrawer.value.claimedDays = null; }, [0, 'facts', 'specs', 'wasteDrawer', 'value', 'catsForClaim'], /requires claimedDays/);
  rejectsCatalog(data => { data[0].facts.specs.wasteDrawer.value.catsForClaim = 5; }, [0, 'facts', 'specs', 'wasteDrawer', 'value', 'catsForClaim'], /exceeds the recommended cat count/);
  rejectsCatalog(data => { data[0].facts.costs.monthlyItems[0].unitsPerMonth = null; }, [0, 'facts', 'costs', 'coverage'], /Complete coverage/);
});

test('editorial facts and product order are identical after merchant activation, shutdown and tracking changes', () => {
  const baseline = JSON.stringify(listEditorialLitterBoxes());
  const variants = [
    withMerchants({ neakasa: { active: true } }),
    withMerchants({ amazon: { active: false }, neakasa: { active: false, advertiserId: null } }),
    withMerchants({ neakasa: { active: true, advertiserId: '12345', defaultCtaLabel: 'Fixture CTA' } }),
  ];
  for (const registry of variants) {
    const catalog = createLitterBoxCatalog(litterBoxData, registry);
    assert.equal(JSON.stringify(catalog.listEditorialLitterBoxes()), baseline);
    assert.deepEqual(slugs.map(catalog.getEditorialLitterBox), listEditorialLitterBoxes());
  }
});

test('editorial facts stay byte-identical with reordered, removed and disabled offers while rendered choices change', () => {
  const registry = withMerchants({ neakasa: { active: true } });
  const authored = createLitterBoxCatalog(litterBoxData, registry);
  const swapped = structuredClone(litterBoxData);
  for (const product of swapped) product.offers.reverse();
  const withoutOffers = swapped.map(product => ({ ...product, offers: [] }));
  const choose = catalog => catalog.listEditorialLitterBoxes().map(facts => ({
    facts,
    anchors: catalog.resolveLitterBoxOffers(facts.slug, context).map(link => affiliateAnchorProps(link)),
  }));
  const before = choose(authored);
  const variants = [createLitterBoxCatalog(swapped, registry), createLitterBoxCatalog(withoutOffers, registry),
    createLitterBoxCatalog(litterBoxData, withMerchants({ amazon: { active: false } }))];
  for (const catalog of variants) {
    assert.equal(JSON.stringify(catalog.listEditorialLitterBoxes()), JSON.stringify(listEditorialLitterBoxes()));
    const after = choose(catalog);
    assert.deepEqual(after.map(row => row.facts), before.map(row => row.facts));
    assert.notDeepEqual(after.map(row => row.anchors), before.map(row => row.anchors));
  }
  assert.deepEqual(authored.resolveLitterBoxOffers('neakasa-m1-plus', context).map(link => link.merchantKey), ['neakasa', 'amazon']);
  assert.deepEqual(variants[0].resolveLitterBoxOffers('neakasa-m1-plus', context).map(link => link.merchantKey), ['amazon', 'neakasa']);
  assert.ok(choose(variants[1]).every(row => row.anchors.length === 0));
  assert.deepEqual(variants[2].resolveLitterBoxOffers('neakasa-m1-plus', context), []);
});

test('resolves pending and overseas offers with Phase 1 eligibility and same-product Amazon fallback', () => {
  const neakasa = resolveLitterBoxOffers('neakasa-m1-plus', context);
  assert.deepEqual(neakasa.map(link => link.merchantKey), ['amazon']);
  assert.equal(neakasa[0].href, 'https://www.amazon.com/dp/B0CSKBWBF6?tag=pawandsage21-20');
  const attrs = affiliateAnchorProps(neakasa[0]);
  assert.equal(attrs['data-umami-event-network'], 'amazon');
  assert.equal(attrs['data-umami-event-merchant'], 'amazon');
  assert.equal(attrs['data-umami-event-product-key'], 'neakasa-m1-plus');
  assert.equal(new URL(neakasa[0].href).searchParams.has('clickref'), false);
  assert.deepEqual(resolveLitterBoxOffers('neakasa-m1-plus', { ...context, market: 'CA' }), []);
  assert.deepEqual(resolveLitterBoxOffers('litter-robot-5', context), []);
  assert.deepEqual(resolveLitterBoxOffers('unknown-box', context), []);
});

test('emits deterministic Awin clickref and the Phase 1 merchant and network attributes', () => {
  const registry = withMerchants({ neakasa: { active: true } });
  const catalog = createLitterBoxCatalog(litterBoxData, registry);
  const slug = 'neakasa-m1-plus';
  const direct = litterBoxData.find(row => row.facts.slug === slug).offers[0];
  const [link] = catalog.resolveLitterBoxOffers(slug, context);
  const subId = buildSubId({ ...context, productKey: slug, offerKey: direct.key });
  const url = new URL(link.href);
  assert.equal(url.origin + url.pathname, 'https://www.awin1.com/cread.php');
  assert.deepEqual([...url.searchParams], [
    ['awinmid', '37918'], ['awinaffid', '3141803'], ['clickref', subId], ['ued', direct.target.canonicalUrl],
  ]);
  assert.deepEqual(affiliateAnchorProps(link), {
    href: link.href, rel: 'sponsored nofollow noopener', target: '_blank',
    'data-umami-event': 'affiliate-click', 'data-umami-event-article': context.pageSlug,
    'data-umami-event-position': context.position, 'data-umami-event-page': context.pagePath,
    'data-umami-event-merchant': 'neakasa', 'data-umami-event-network': 'awin',
    'data-umami-event-product': 'Neakasa M1 Plus', 'data-umami-event-product-key': slug,
    'data-umami-event-offer-key': direct.key, 'data-umami-event-subid': subId,
  });
  assert.deepEqual(catalog.resolveLitterBoxOffers(slug, context)[0], link);
  assert.notEqual(catalog.resolveLitterBoxOffers(slug, { ...context, position: 'table-1' })[0].subId, subId);
});
