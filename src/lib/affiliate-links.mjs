import { createHash } from 'node:crypto';
import { z } from 'zod';
import { getMerchant, Https, Key, Market, MerchantKey, merchants, parseHttpsUrl, Text } from './merchants.mjs';

const ASIN = z.string().regex(/^[A-Z0-9]{10}$/);
const Target = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('asin'), asin: ASIN }),
  z.strictObject({ kind: z.literal('brand'), canonicalUrl: Https, sku: Text.optional() }),
]);
export const offerSchema = z.strictObject({
  key: Key,
  merchantKey: MerchantKey,
  market: Market,
  target: Target,
  promoKey: Key.optional(),
});
const Tracking = z.strictObject({
  pageSlug: z.string().regex(/^[a-z0-9]+(?:[-/][a-z0-9]+)*$/),
  position: Key,
  productKey: Key.optional(),
  offerKey: Key.optional(),
}).refine(context => Boolean(context.productKey || context.offerKey));

export const AMAZON_TAG = merchants.amazon.tag;
export const AWIN_ENDPOINT = 'https://www.awin1.com/cread.php';
export const SUB_ID_PATTERN = /^ps1[a-z0-9]{16,47}$/;
const REL = 'sponsored nofollow noopener';
const AMAZON_HOSTS = new Set(['www.amazon.com', 'amazon.com']);
const digest = value => createHash('sha256').update(value).digest('hex').slice(0, 16);
const tuple = ({ pageSlug, position, productKey, offerKey }) =>
  JSON.stringify([pageSlug, position, productKey ?? null, offerKey ?? null]);
const hint = (value, limit) => (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, limit);

export function buildSubId(context, maxLen = 50) {
  const limit = Math.min(50, maxLen);
  if (!Number.isInteger(limit) || limit < 19) throw new RangeError('Sub-ID length must allow at least 19 characters');
  const { pageSlug, position, offerKey, productKey } = context;
  const hints = hint(pageSlug, 12) + hint(position, 7) + hint(offerKey ?? productKey, 12);
  return `ps1${hints.slice(0, limit - 19)}${digest(tuple(context))}`;
}

export function recordSubId(map, subId, context) {
  const serialized = tuple(context);
  if (map.has(subId) && map.get(subId) !== serialized) {
    throw new Error(`Sub-ID collision for ${subId}: ${map.get(subId)} and ${serialized}`);
  }
  map.set(subId, serialized);
}

export function buildAmazonHref(asin) {
  return `https://www.amazon.com/dp/${ASIN.parse(asin)}?tag=${AMAZON_TAG}`;
}

function isMerchantDestination(merchant, href) {
  const url = parseHttpsUrl(href);
  return Boolean(url && merchant.destinationHosts.includes(url.hostname));
}

function awinHref(merchant, destination, subId) {
  const base = `${AWIN_ENDPOINT}?awinmid=${merchant.advertiserId}&awinaffid=${merchant.publisherId}`;
  return `${base}${subId ? `&clickref=${subId}` : ''}&ued=${encodeURIComponent(destination)}`;
}

// The curated funnels retain a destination when a program is disabled.
// The renderer validates eligibility and adds the placement reference.
export function buildAwinHref(merchantKey, destination) {
  const merchant = getMerchant(merchantKey);
  if (merchant?.network !== 'awin' || !merchant.advertiserId || !isMerchantDestination(merchant, destination)) return null;
  return awinHref(merchant, destination);
}

function editAwinClickref(href, subId) {
  const hash = href.indexOf('#');
  const beforeHash = hash < 0 ? href : href.slice(0, hash);
  const query = beforeHash.indexOf('?');
  const paramName = parameter => new URLSearchParams(parameter).keys().next().value;
  const parameters = beforeHash.slice(query + 1).split('&').filter(part => paramName(part) !== 'clickref');
  if (subId) {
    const destinationIndex = parameters.findIndex(part => paramName(part) === 'ued');
    parameters.splice(destinationIndex, 0, `clickref=${subId}`);
  }
  return beforeHash.slice(0, query + 1) + parameters.join('&') + (hash < 0 ? '' : href.slice(hash));
}

function templateHref(template, destination, subId) {
  const url = new URL(template.baseHref);
  if (template.style === 'query') {
    url.searchParams.set(template.destinationParam, destination);
    url.searchParams.set(template.subIdParam, subId);
    return url.href;
  }

  const asset = url.pathname.replace(/\/$/, '');
  const encoded = template.destinationEncoding === 'percent-encoded';
  // A literal target with a query or fragment needs the tail of the tracking URL.
  if (!encoded && /[?#]/.test(destination) && (url.search || url.hash)) return null;
  const target = encoded ? encodeURIComponent(destination) : destination;
  return `${url.origin}${asset}/pubref:${subId}/destination:${target}${url.search}${url.hash}`;
}

function trackingFor(context, offerKey, maxLen) {
  const tracking = Tracking.parse({
    pageSlug: context.pageSlug,
    position: context.position,
    productKey: context.productKey,
    offerKey,
  });
  return { ...tracking, subId: buildSubId(tracking, maxLen) };
}

function affiliateLink(href, merchantKey, merchant, tracking, context) {
  const { pageSlug, position, productKey, offerKey, subId } = tracking;
  const product = context.productLabel?.replace(/\s+/g, ' ').trim().slice(0, 120);
  return {
    href,
    label: merchant.defaultCtaLabel,
    merchantKey,
    network: merchant.network,
    subId,
    rel: REL,
    target: '_blank',
    attrs: {
      'data-umami-event': 'affiliate-click',
      'data-umami-event-article': pageSlug,
      'data-umami-event-position': position,
      'data-umami-event-merchant': merchantKey,
      'data-umami-event-network': merchant.network,
      'data-umami-event-page': context.pagePath ?? `/blog/${pageSlug}`,
      ...(product && { 'data-umami-event-product': product }),
      ...(productKey && { 'data-umami-event-product-key': productKey }),
      'data-umami-event-offer-key': offerKey,
      'data-umami-event-subid': subId,
    },
  };
}

export function affiliateAnchorProps({ href, rel, target, attrs }, existingRel) {
  const tokens = Array.isArray(existingRel) ? existingRel : String(existingRel ?? '').split(/\s+/);
  const mergedRel = [...new Set([...rel.split(' '), ...tokens.filter(Boolean)])].join(' ');
  return { href, rel: mergedRel, target, ...attrs };
}

export function buildAffiliateLink(input, context, registry = merchants) {
  const { key, merchantKey, market, target } = offerSchema.parse(input);
  const merchant = getMerchant(merchantKey, registry);
  if (!merchant?.active || market !== (context.market ?? 'US') || !merchant.markets.includes(market)) return null;

  if (merchant.network === 'amazon') {
    if (target.kind !== 'asin' || market !== 'US') return null;
    return affiliateLink(buildAmazonHref(target.asin), merchantKey, merchant, trackingFor(context, key), context);
  }
  if (target.kind !== 'brand' || !isMerchantDestination(merchant, target.canonicalUrl)) return null;

  const tracking = trackingFor(context, key, merchant.template?.subIdMax);
  const href = merchant.network === 'awin'
    ? awinHref(merchant, target.canonicalUrl, tracking.subId)
    : templateHref(merchant.template, target.canonicalUrl, tracking.subId);
  return href && affiliateLink(href, merchantKey, merchant, tracking, context);
}

// The supplied offers belong to one exact variant. Their authored order is
// also the order of eligible CTAs, including any same-variant Amazon fallback.
export function resolveOffers(offers, context, registry = merchants) {
  return offers.map(offer => buildAffiliateLink(offer, context, registry)).filter(Boolean);
}

const one = (url, name) => url.searchParams.getAll(name).length === 1;
const atMostOne = (url, name) => url.searchParams.getAll(name).length <= 1;

export function inspectLegacyAffiliate(href, registry = merchants) {
  const url = parseHttpsUrl(href);
  if (!url) return null;
  if (AMAZON_HOSTS.has(url.hostname) && one(url, 'tag') && url.searchParams.get('tag') === AMAZON_TAG) {
    const asin = url.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i)?.[1];
    return { merchantKey: 'amazon', offerKey: `amazon-${asin?.toLowerCase() ?? digest(href)}` };
  }
  if (url.origin + url.pathname !== AWIN_ENDPOINT) return null;
  if (!['awinmid', 'awinaffid', 'ued'].every(name => one(url, name)) || !atMostOne(url, 'clickref')) return null;

  const mid = url.searchParams.get('awinmid');
  const publisher = url.searchParams.get('awinaffid');
  const destination = url.searchParams.get('ued');
  const match = Object.entries(registry).find(([, merchant]) =>
    merchant.network === 'awin' && merchant.advertiserId === mid && merchant.publisherId === publisher);
  if (!match || !isMerchantDestination(match[1], destination)) return null;
  return { merchantKey: match[0], offerKey: `awin-${mid}-${digest(destination)}`, destination };
}

// A wider scan surfaces legacy destinations for review even when the exact
// retailer or tracking asset cannot be verified against the registry.
export function affiliateNetworkForUrl(href, registry = merchants) {
  const url = typeof href === 'string' ? URL.parse(href) : null;
  if (!url || !['https:', 'http:'].includes(url.protocol)) return null;
  const { hostname } = url;
  if (/(^|\.)awin1?\.com$/i.test(hostname)) return 'awin';
  if (/(^|\.)amzn\.to$/i.test(hostname)
    || (/(^|\.)amazon\.[a-z.]+$/i.test(hostname) && url.searchParams.has('tag'))) return 'amazon';
  const approved = Object.values(registry).find(merchant => merchant.template
    && new URL(merchant.template.baseHref).hostname === hostname);
  if (approved) return approved.network;
  if (/(^|\.)(sjv\.io|pxf\.io|7eer\.net|ojrq\.net|evyy\.net|impactradius\.com)$/i.test(hostname)) return 'impact';
  if (/(^|\.)(skimresources\.com|redirectingat\.com|skimlinks\.com|sovrn\.com)$/i.test(hostname)) return 'skimlinks';
  if (/(^|\.)shareasale\.com$/i.test(hostname)) return 'shareasale';
  if (/(^|\.)chewy\.com$/i.test(hostname) && url.search) return 'chewy';
  return null;
}

export function decorateLegacyAffiliate(href, context, registry = merchants) {
  const legacy = inspectLegacyAffiliate(href, registry);
  if (!legacy) return null;
  const { merchantKey, offerKey } = legacy;
  const merchant = getMerchant(merchantKey, registry);
  if (!merchant.active || !merchant.markets.includes(context.market ?? 'US')) return null;

  const tracking = trackingFor(context, context.offerKey ?? offerKey);
  const trackedHref = merchant.network === 'awin' ? editAwinClickref(href, tracking.subId) : href;
  return affiliateLink(trackedHref, merchantKey, merchant, tracking, context);
}

export function legacyItemListHref(href) {
  const legacy = inspectLegacyAffiliate(href);
  if (!legacy || !getMerchant(legacy.merchantKey).active) return undefined;
  return legacy.destination ? editAwinClickref(href) : href;
}
