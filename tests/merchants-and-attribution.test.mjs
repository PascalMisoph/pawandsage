import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  affiliateAnchorProps, buildAffiliateLink, buildAmazonHref, buildAwinHref, buildSubId,
  decorateLegacyAffiliate, inspectLegacyAffiliate, legacyItemListHref, recordSubId, resolveOffers, SUB_ID_PATTERN,
} from '../src/lib/affiliate-links.mjs';
import { funnelFor, MONEY_PAGES, stickyFor } from '../src/lib/funnels.mjs';
import { getActiveMerchants, getMerchant, getRegistryDigest, merchants, validateRegistry } from '../src/lib/merchants.mjs';
import { getPromo, getTuftAndPawPromo } from '../src/lib/promos.mjs';
import rehypeAffiliateLinks from '../src/lib/rehype-affiliate-links.mjs';
import rehypeFunnelBox from '../src/lib/rehype-funnel-box.mjs';

const context = {
  pageSlug: 'litter-robot-vs-neakasa-m1',
  pagePath: '/blog/litter-robot-vs-neakasa-m1',
  position: 'productcard-1',
  productKey: 'neakasa-m1-plus',
  productLabel: 'Neakasa M1 Plus',
  market: 'US',
};
const amazonOffer = {
  key: 'neakasa-amazon-us', merchantKey: 'amazon', market: 'US', target: { kind: 'asin', asin: 'B0CSKBWBF6' },
};
const brandOffer = (merchantKey, canonicalUrl, market = 'US') => ({
  key: `${merchantKey}-direct`, merchantKey, market, target: { kind: 'brand', canonicalUrl },
});
const neakasaOffer = brandOffer('neakasa', 'https://www.neakasa.com/products/neakasa-m1-cat-litter-box');
const tuftOffer = brandOffer('tuft-and-paw', 'https://www.tuftandpaw.com/products/really-great-cat-litter');
const prettyOffer = brandOffer('prettylitter', 'https://www.prettylitter.com/');
const tuftLegacy = buildAwinHref('tuft-and-paw', tuftOffer.target.canonicalUrl);
const prettyLegacy = buildAwinHref('prettylitter', prettyOffer.target.canonicalUrl);

function changeMerchant(key, change) {
  const copy = structuredClone(merchants);
  Object.assign(copy[key], change);
  return copy;
}

// Reserved .example assets exercise template mechanics without enrolling a program.
const queryTemplate = {
  style: 'query', baseHref: 'https://tracker.example/asset/mock?source=fixture#terms',
  destinationParam: 'u', subIdParam: 'subId1', subIdMax: 28,
};
function fixtureRegistry(key, template) {
  return validateRegistry(changeMerchant(key, { active: true, advertiserId: 'fixture', template }));
}

const props = link => affiliateAnchorProps(link);
const parameters = href => new URL(href).searchParams;

test('loads the nine merchants with only the three approved programs active', () => {
  assert.deepEqual(validateRegistry(merchants), merchants);
  assert.equal(Object.keys(merchants).length, 9);
  assert.deepEqual(getActiveMerchants('US').map(merchant => merchant.key), ['amazon', 'tuft-and-paw', 'prettylitter']);
  assert.deepEqual(getActiveMerchants('CA').map(merchant => merchant.key), ['tuft-and-paw']);
  assert.equal(getMerchant('amazon').tag, 'pawandsage21-20');
  assert.equal(getMerchant('tuft-and-paw').advertiserId, '59149');
  assert.equal(getMerchant('prettylitter').advertiserId, '126553');
  assert.equal(getMerchant('neakasa').advertiserId, '37918');
  assert.equal(getMerchant('petscosset').advertiserId, null);
  assert.equal(getMerchant('toString'), undefined);
});

test('rejects unknown fields across the registry, template, offer and target', () => {
  assert.throws(() => validateRegistry({ ...merchants, unauthorized: merchants.amazon }), /unrecognized/i);
  assert.throws(() => validateRegistry(changeMerchant('amazon', { commissionRate: 10 })), /commissionRate/);
  assert.throws(() => fixtureRegistry('whisker', { ...queryTemplate, rate: 10 }), /rate/);
  assert.throws(() => buildAffiliateLink({ ...amazonOffer, commission: 10 }, context), /commission/);
  assert.throws(() => buildAffiliateLink({ ...amazonOffer, target: { ...amazonOffer.target, payout: 10 } }, context), /payout/);
});

test('rejects duplicate IDs, wrong network keys and incomplete active programs', () => {
  assert.throws(() => validateRegistry(changeMerchant('neakasa', { advertiserId: '59149' })), /Duplicate advertiser ID/);
  assert.throws(() => validateRegistry({ ...merchants, petsafe: merchants.petkit }), /Expected partnerize/);
  assert.throws(() => validateRegistry(changeMerchant('petscosset', { active: true })), /require an advertiser ID/);
  assert.throws(() => validateRegistry(changeMerchant('prettylitter', { markets: [] })), /require a market/);
  assert.throws(() => validateRegistry(changeMerchant('prettylitter', { destinationHosts: [] })), /require destination hosts/);
  assert.throws(() => validateRegistry(changeMerchant('prettylitter', { destinationHosts: ['*.prettylitter.com'] })), /hostname/);
  for (const key of ['whisker', 'petlibro', 'petsafe', 'petkit']) {
    assert.throws(() => fixtureRegistry(key, null), /require an approved template/);
  }
});

test('validates approved HTTPS assets and their reserved parameters', () => {
  for (const baseHref of [
    'http://tracker.example/asset', 'https://tracker.example/', 'https://user@tracker.example/asset',
    'https://tracker.example:443/asset', 'https://tracker.example/asset?u=one&u=two',
  ]) {
    assert.throws(() => fixtureRegistry('whisker', { ...queryTemplate, baseHref }), /template/);
  }
  assert.throws(() => fixtureRegistry('whisker', { ...queryTemplate, destinationParam: 'subId1' }), /Invalid tracking asset/);
  assert.throws(() => fixtureRegistry('whisker', { ...queryTemplate, subIdParam: 'ref' }), /Invalid tracking asset/);
  assert.throws(() => fixtureRegistry('petkit', queryTemplate), /Invalid tracking asset/);
});

test('registry digest is stable across formatting and changes with link configuration', () => {
  const reordered = Object.fromEntries(Object.entries(merchants).reverse().map(([key, merchant]) =>
    [key, Object.fromEntries(Object.entries(merchant).reverse())]));
  assert.equal(getRegistryDigest(reordered), getRegistryDigest());
  assert.notEqual(getRegistryDigest(changeMerchant('tuft-and-paw', { active: false })), getRegistryDigest());
});

test('Sub-ID uses capped sanitized hints and the hash of the full tuple', () => {
  const input = {
    pageSlug: 'A!BC-DEfg_0123456789', position: 'Productcard-12345', offerKey: 'Tuft-&-Paw-Litter-555',
  };
  const hash = createHash('sha256')
    .update(JSON.stringify([input.pageSlug, input.position, null, input.offerKey])).digest('hex').slice(0, 16);
  const full = buildSubId(input);
  assert.equal(full, `ps1abcdefg01234producttuftpawlitte${hash}`);
  assert.equal(full, buildSubId(input, 90));
  assert.equal(full.length, 50);
  assert.equal(buildSubId(input, 27), `ps1abcdefg0${hash}`);
  assert.equal(buildSubId(input, 19), `ps1${hash}`);
  assert.match(buildSubId({ ...context, offerKey: null }), /^ps1.{19}neakasam1plu[a-f0-9]{16}$/);
  assert.throws(() => buildSubId(input, 18), RangeError);
});

test('Sub-IDs distinguish tuples with identical hints and the collision check detects conflicts', () => {
  const map = new Map();
  const first = { ...context, pageSlug: 'a-b', offerKey: amazonOffer.key };
  const second = { ...first, pageSlug: 'ab' };
  assert.notEqual(buildSubId(first), buildSubId(second));
  recordSubId(map, buildSubId(first), first);
  recordSubId(map, buildSubId(first), first);
  assert.throws(() => recordSubId(map, buildSubId(first), second), /collision/);
  for (let index = 0; index < 1024; index++) {
    const varied = { ...first, position: `productcard-${index}` };
    const id = buildSubId(varied);
    assert.match(id, SUB_ID_PATTERN);
    recordSubId(map, id, varied);
  }
  assert.equal(map.size, 1024);
});

test('builds the canonical tagged Amazon href and preserves valid legacy hrefs exactly', () => {
  const expected = 'https://www.amazon.com/dp/B0CSKBWBF6?tag=pawandsage21-20';
  assert.equal(buildAmazonHref('B0CSKBWBF6'), expected);
  assert.equal(buildAffiliateLink(amazonOffer, context).href, expected);
  const legacy = 'https://amazon.com/litter-box/dp/B0CSKBWBF6/?ref=already%20set&tag=pawandsage21-20#details';
  assert.equal(decorateLegacyAffiliate(legacy, context).href, legacy);
  assert.equal(inspectLegacyAffiliate(legacy).offerKey, 'amazon-b0cskbwbf6');
  assert.equal(parameters(expected).has('clickref'), false);
  for (const href of [
    expected.replace('www.amazon.com', 'www.amazon.ca'), expected.replace('www.amazon.com', 'www.amazon.com.example'),
    expected.replace('https://', 'http://'), `${expected}&tag=pawandsage21-20`,
    expected.replace('?tag=', '?other='), expected.replace('tag=pawandsage21-20', 'tag=wrong'),
  ]) assert.equal(decorateLegacyAffiliate(href, context), null, href);
});

test('builds Awin hrefs with the verified publisher and clickref before the encoded target', () => {
  const destination = `${tuftOffer.target.canonicalUrl}?color=sage%20green&size=1#terms`;
  const link = buildAffiliateLink(brandOffer('tuft-and-paw', destination), context);
  const url = new URL(link.href);
  assert.equal(url.origin + url.pathname, 'https://www.awin1.com/cread.php');
  assert.deepEqual([...url.searchParams], [
    ['awinmid', '59149'], ['awinaffid', '3141803'], ['clickref', link.subId], ['ued', destination],
  ]);
  assert.ok(link.href.endsWith(`ued=${encodeURIComponent(destination)}`));
  assert.equal(buildAffiliateLink(brandOffer('tuft-and-paw', destination, 'CA'), { ...context, market: 'CA' }).merchantKey, 'tuft-and-paw');
  assert.equal(buildAffiliateLink(brandOffer('prettylitter', 'https://prettylitter.com/', 'CA'), { ...context, market: 'CA' }), null);
});

test('patches legacy Awin refs without re-encoding other parameters or changing the fragment', () => {
  const destination = `${prettyOffer.target.canonicalUrl}?ref=summer%20sale#terms`;
  const href = `${prettyLegacy.split('&ued=')[0]}&extra=one%20two&%75ed=${encodeURIComponent(destination)}&extra=two&clickref=old#as%20written`;
  const result = decorateLegacyAffiliate(href, context);
  const expected = href.replace('&%75ed=', `&clickref=${result.subId}&%75ed=`).replace('&clickref=old', '');
  assert.equal(result.href, expected);
  assert.equal(parameters(result.href).get('ued'), destination);
  assert.equal(decorateLegacyAffiliate(result.href, context).href, result.href);
  assert.equal(legacyItemListHref(result.href), href.replace('&clickref=old', ''));
});

test('rejects legacy Awin links with ambiguous parameters or unapproved hosts, endpoints and IDs', () => {
  for (const href of [
    tuftLegacy.replace('cread.php', 'awclick.php'), tuftLegacy.replace('www.awin1.com', 'www.awin1.com.example'),
    tuftLegacy.replace('3141803', '3'), tuftLegacy.replace('59149', '0'), `${tuftLegacy}&awinmid=59149`,
    `${tuftLegacy}&awinaffid=3141803`, `${tuftLegacy}&ued=https://www.tuftandpaw.com/`, `${tuftLegacy}&clickref=a&clickref=b`,
    tuftLegacy.replace('www.tuftandpaw.com', 'www.tuftandpaw.com.example'),
    tuftLegacy.replace('https%3A', 'http%3A'), tuftLegacy.replace('www.tuftandpaw.com', 'www.tuftandpaw.com%3A443'),
  ]) assert.equal(decorateLegacyAffiliate(href, context), null, href);
  assert.equal(buildAffiliateLink(brandOffer('tuft-and-paw', 'https://offers.tuftandpaw.com/'), context), null);
  assert.equal(buildAffiliateLink(brandOffer('tuft-and-paw', 'https://tuftandpaw.com/terms'), context).merchantKey, 'tuft-and-paw');
});

test('pending Awin, Impact, Partnerize and CJ programs yield no unverified destination', () => {
  for (const [key, host] of [
    ['neakasa', 'neakasa.com'], ['petscosset', 'petscosset.com'], ['whisker', 'litter-robot.com'],
    ['petlibro', 'petlibro.com'], ['petsafe', 'petsafe.com'], ['petkit', 'us.petkit.com'],
  ]) assert.equal(buildAffiliateLink(brandOffer(key, `https://${host}/`), context), null, key);
  const legacy = buildAwinHref('neakasa', neakasaOffer.target.canonicalUrl);
  assert.equal(inspectLegacyAffiliate(legacy).merchantKey, 'neakasa');
  assert.equal(decorateLegacyAffiliate(legacy, context), null);
});

test('approved query templates use the issued path and preserve other parameters', () => {
  for (const [key, host, destinationParam, subIdParam] of [
    ['whisker', 'litter-robot.com', 'u', 'subId1'],
    ['petsafe', 'www.petsafe.com', 'destination', 'pubref'],
    ['petkit', 'us.petkit.com', 'url', 'sid'],
  ]) {
    const registry = fixtureRegistry(key, { ...queryTemplate, destinationParam, subIdParam });
    const destination = `https://${host}/?color=cream#terms`;
    const result = buildAffiliateLink(brandOffer(key, destination), context, registry);
    const url = new URL(result.href);
    assert.equal(url.origin + url.pathname, 'https://tracker.example/asset/mock');
    assert.equal(url.hash, '#terms');
    assert.equal(url.searchParams.get('source'), 'fixture');
    assert.equal(url.searchParams.get(destinationParam), destination);
    assert.equal(url.searchParams.get(subIdParam), result.subId);
    assert.equal(result.subId.length, 28);
  }
});

test('approved Partnerize paths follow the supplied destination encoding', () => {
  const destination = 'https://www.petsafe.com/p/asset/?color=sage#details';
  for (const destinationEncoding of ['literal', 'percent-encoded']) {
    const registry = fixtureRegistry('petsafe', {
      style: 'partnerize-path', baseHref: 'https://tracker.example/campaign/mock/', destinationEncoding, subIdMax: 30,
    });
    const link = buildAffiliateLink(brandOffer('petsafe', destination), context, registry);
    const target = destinationEncoding === 'literal' ? destination : encodeURIComponent(destination);
    assert.equal(link.href, `https://tracker.example/campaign/mock/pubref:${link.subId}/destination:${target}`);
    assert.equal(link.subId.length, 30);
  }
});

test('returns only eligible offers for the exact variant, in authored order', () => {
  assert.deepEqual(resolveOffers([neakasaOffer, amazonOffer], context).map(link => link.merchantKey), ['amazon']);
  assert.deepEqual(resolveOffers([neakasaOffer], context), []);
  assert.deepEqual(resolveOffers([neakasaOffer, amazonOffer], { ...context, market: 'CA' }), []);
  const enabled = validateRegistry(changeMerchant('neakasa', { active: true }));
  assert.deepEqual(resolveOffers([neakasaOffer, amazonOffer], context, enabled).map(link => link.merchantKey), ['neakasa', 'amazon']);
  assert.deepEqual(resolveOffers([amazonOffer, neakasaOffer], context, enabled).map(link => link.merchantKey), ['amazon', 'neakasa']);
});

test('emits retailer-specific Umami metadata and a distinct ID for each placement', () => {
  for (const [offer, network] of [[prettyOffer, 'awin'], [tuftOffer, 'awin'], [amazonOffer, 'amazon']]) {
    const link = buildAffiliateLink(offer, context);
    const attributes = props(link);
    assert.deepEqual(attributes, {
      href: link.href, rel: 'sponsored nofollow noopener', target: '_blank',
      'data-umami-event': 'affiliate-click', 'data-umami-event-article': context.pageSlug,
      'data-umami-event-position': context.position, 'data-umami-event-merchant': offer.merchantKey,
      'data-umami-event-network': network, 'data-umami-event-page': context.pagePath,
      'data-umami-event-product': context.productLabel, 'data-umami-event-product-key': context.productKey,
      'data-umami-event-offer-key': offer.key, 'data-umami-event-subid': link.subId,
    });
    assert.match(link.subId, SUB_ID_PATTERN);
    assert.notEqual(buildAffiliateLink(offer, { ...context, position: 'image-1' }).subId, link.subId);
  }
});

test('program eligibility affects resolved offers without changing authored guide picks', () => {
  const guides = JSON.stringify(MONEY_PAGES);
  const editorial = Object.freeze([
    Object.freeze({ key: 'neakasa-m1-plus', product: 'Neakasa M1 Plus', reason: 'Open-top design', offers: Object.freeze([neakasaOffer, amazonOffer]) }),
    Object.freeze({ key: 'litter-robot-4', product: 'Litter-Robot 4', reason: 'Enclosed design', offers: Object.freeze([{ ...amazonOffer,
      key: 'litter-robot-4-amazon-us', target: { kind: 'asin', asin: 'B0B7835C46' },
    }]) }),
  ]);
  const before = JSON.stringify(editorial.map(({ product, reason }) => ({ product, reason })));
  const enabled = validateRegistry(changeMerchant('neakasa', { active: true }));
  const destinations = registry => editorial.map(({ key, offers }) =>
    resolveOffers(offers, { ...context, productKey: key }, registry)[0].href);
  assert.notEqual(destinations(enabled)[0], destinations(merchants)[0]);
  assert.equal(destinations(enabled)[1], destinations(merchants)[1]);
  assert.equal(JSON.stringify(editorial.map(({ product, reason }) => ({ product, reason }))), before);
  assert.equal(JSON.stringify(MONEY_PAGES), guides);
  assert.equal(stickyFor('litter-robot-alternatives').name, 'Neakasa M1 Plus Open-Top');
});

test('stable promo keys honor the inclusive cutoff and merchant eligibility', () => {
  const last = new Date('2026-12-31T23:59:59.999Z');
  const cutoff = new Date('2027-01-01T00:00:00Z');
  const key = 'furniture-and-accessories';
  assert.ok(getPromo(key, last)?.code);
  assert.equal(getPromo(key, cutoff), null);
  assert.equal(getPromo('unknown-promo', last), null);
  assert.equal(getTuftAndPawPromo(last, validateRegistry(changeMerchant('tuft-and-paw', { active: false }))), null);
  assert.ok(buildAffiliateLink({ ...tuftOffer, promoKey: key }, context));
});

const string = value => ({ type: 'text', value });
const el = (tagName, properties = {}, children = []) => ({ type: 'element', tagName, properties, children });
const js = (name, attributes, children = []) => ({
  type: 'mdxJsxFlowElement', name,
  attributes: Object.entries(attributes).map(([name, value]) => ({ type: 'mdxJsxAttribute', name, value })),
  children,
});
const root = (...children) => ({ type: 'root', children });
function* walk(node) {
  yield node;
  for (const child of node.children ?? []) yield* walk(child);
}
function decorate(tree, slug = 'sample', ext = 'mdx') {
  return rehypeAffiliateLinks()(tree, { path: `/blog/${slug}.${ext}` });
}

test('counts Markdown body, heading and table placements with their existing names', () => {
  const link = () => el('a', { href: buildAmazonHref('B0CSKBWBF6') }, [string('Litter box')]);
  const tree = decorate(root(
    el('p', {}, [link()]), el('h2', {}, [link()]),
    el('table', {}, [el('tbody', {}, [el('tr', {}, [el('td', {}, [link()])])])]),
  ));
  assert.equal(tree.children[0].properties.className[0], 'disclosure');
  assert.deepEqual([...walk(tree)].filter(node => node.tagName === 'a')
    .map(node => node.properties.dataUmamiEventPosition), ['inline-1', 'heading-1', 'table-1']);
});

test('raw HTML anchors in both quote styles get one set of event attributes, including linked images', () => {
  const raw = `<aside class='product-card'><a class='product-card-image-link' href='${tuftLegacy.replaceAll('&', '&amp;')}' data-umami-event='affiliate-click' data-umami-event-merchant='awin' target='_self'><img alt='Tofu litter' src='/demo.png'></a><p class="product-card-name">Tofu litter</p><a class="product-card-cta" href="${prettyLegacy.replaceAll('&', '&amp;')}" rel="noreferrer">Buy</a></aside>`;
  const tree = decorate(root({ type: 'raw', value: raw }), 'raw-card', 'md');
  assert.equal(tree.children[0].properties.className[0], 'disclosure');
  const [image, cta] = [...walk(tree)].filter(node => node.tagName === 'a').map(node => node.properties);
  assert.equal(image.dataUmamiEventProduct, 'Tofu litter');
  assert.equal(image.dataUmamiEventPosition, 'image-1');
  assert.equal(image.dataUmamiEventMerchant, 'tuft-and-paw');
  assert.equal(image.target, '_blank');
  assert.equal(parameters(image.href).get('clickref'), image.dataUmamiEventSubid);
  assert.equal(cta.dataUmamiEventMerchant, 'prettylitter');
  assert.equal(cta.dataUmamiEventPosition, 'productcard-1');
  assert.equal(cta.rel, 'sponsored nofollow noopener noreferrer');
});

test('MDX literal anchors replace existing tracking and keep ordinary manufacturer citations', () => {
  const direct = 'https://www.tuftandpaw.com/pages/return-policy';
  const affiliate = js('a', {
    href: tuftLegacy, rel: 'noreferrer', 'data-umami-event': 'affiliate-click', 'data-umami-event-merchant': 'awin',
  }, [string('Check litter price')]);
  const citation = js('a', { href: direct }, [string('Returns policy')]);
  const tree = decorate(root(affiliate, citation));
  const attributes = Object.fromEntries(affiliate.attributes.map(attr => [attr.name, attr.value]));
  assert.equal(new Set(affiliate.attributes.map(attr => attr.name)).size, affiliate.attributes.length);
  assert.equal(attributes['data-umami-event-merchant'], 'tuft-and-paw');
  assert.equal(attributes['data-umami-event-network'], 'awin');
  assert.equal(attributes['data-umami-event-product'], 'Check litter price');
  assert.equal(parameters(attributes.href).get('clickref'), attributes['data-umami-event-subid']);
  assert.deepEqual(citation.attributes, js('a', { href: direct }).attributes);
  assert.equal(tree.children[0].properties.className[0], 'disclosure');
});

test('the disclosure detector covers ProductCard images, article OfferButtons and the calculator', () => {
  const action = el('p', {}, [string('Call your veterinarian or an emergency clinic right away.')]);
  for (const component of [js('ProductCard', { image: '/demo.png' }), js('OfferButtons', { disclosure: 'article' }), js('LitterBoxCostCalculator', {})]) {
    const tree = decorate(root(action, component), 'heatstroke-in-cats');
    assert.equal(tree.children[0], action);
    assert.equal(tree.children[1].properties.className[0], 'disclosure');
    assert.equal(tree.children[2], component);
  }
  const standalone = js('OfferButtons', {});
  assert.deepEqual(decorate(root(standalone)).children, [standalone]);
  const following = js('ProductCard', {});
  const tree = decorate(root(standalone, following));
  assert.equal(tree.children[1].properties.className[0], 'disclosure');
});

test('a hidden notice cannot serve as the first-link disclosure', () => {
  const hidden = el('div', { hidden: true }, [el('p', {}, [string('We may earn a commission.')])]);
  const purchase = el('a', { href: prettyLegacy }, [string('PrettyLitter')]);
  const tree = decorate(root(hidden, purchase));
  assert.equal(tree.children[0], hidden);
  assert.equal(tree.children[1].properties.className[0], 'disclosure');
});

test('an ineligible named-seller link retains its editorial text as plain text', () => {
  const href = buildAwinHref('neakasa', neakasaOffer.target.canonicalUrl);
  const purchase = js('a', { href, 'data-umami-event': 'affiliate-click' }, [string('Visit Neakasa')]);
  const tree = decorate(root(purchase));
  assert.deepEqual(tree.children, [js('span', { 'data-affiliate-gap': 'neakasa' }, [string('Visit Neakasa')])]);
});

test('funnel builder keeps authored picks and internal funnel-click while shared attribution runs once', () => {
  const slug = 'how-to-stop-cat-scratching-furniture';
  const pickNames = funnelFor(slug).money.picks.map(pick => pick.name);
  const file = { path: `/blog/${slug}.md` };
  const tree = root(el('p', {}, [string('Intro')]), el('h2', {}, [string('Advice')]));
  rehypeFunnelBox()(tree, file);
  decorate(tree, slug, 'md');
  const links = [...walk(tree)].filter(node => node.tagName === 'a');
  const picks = links.filter(node => node.properties.dataUmamiEvent === 'affiliate-click');
  assert.deepEqual(picks.map(node => node.children[0].value), [...pickNames, pickNames[0]]);
  assert.deepEqual(picks.map(node => node.properties.dataUmamiEventPosition), ['funnel-1', 'funnel-2', 'funnel-3', 'funnel-4']);
  assert.ok(links.some(node => node.properties.dataUmamiEvent === 'funnel-click' && node.properties.href.startsWith('/blog/')));
});
