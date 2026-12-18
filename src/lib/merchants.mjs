import { createHash } from 'node:crypto';
import { z } from 'zod';
import registryData from '../data/merchants.json' with { type: 'json' };

const networks = {
  amazon: 'amazon',
  'tuft-and-paw': 'awin',
  prettylitter: 'awin',
  petscosset: 'awin',
  neakasa: 'awin',
  whisker: 'impact',
  petlibro: 'impact',
  petsafe: 'partnerize',
  petkit: 'cj',
};

export function parseHttpsUrl(href) {
  if (typeof href !== 'string' || /[\s\u0000-\u001f\u007f\\]/.test(href)) return null;
  const authority = /^https:\/\/([^/?#]+)/i.exec(href)?.[1];
  if (!authority) return null;
  const url = URL.parse(href);
  return url && authority.toLowerCase() === url.hostname ? url : null;
}

export const MerchantKey = z.enum(Object.keys(networks));
export const Key = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const Text = z.string().trim().min(1);
export const Market = z.enum(['US', 'CA']);
export const Https = z.url({ protocol: /^https$/ }).refine(href => Boolean(parseHttpsUrl(href)));

const Id = z.string().regex(/^\d+$/);
const Param = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]*$/);
const SubIdMax = z.int().min(19);
const ApprovedTemplate = z.discriminatedUnion('style', [
  z.strictObject({
    style: z.literal('query'),
    baseHref: Https,
    destinationParam: Param,
    subIdParam: Param,
    subIdMax: SubIdMax,
  }),
  z.strictObject({
    style: z.literal('partnerize-path'),
    baseHref: Https,
    destinationEncoding: z.enum(['literal', 'percent-encoded']),
    subIdMax: SubIdMax,
  }),
]);

const fields = {
  displayName: Text,
  defaultCtaLabel: Text,
  active: z.boolean(),
  markets: z.array(Market),
  advertiserId: Text.nullable(),
};
const destinationHosts = z.array(z.hostname().refine(host => host === host.toLowerCase()));
const partnerFields = { ...fields, destinationHosts, template: ApprovedTemplate.nullable() };
const Merchant = z.discriminatedUnion('network', [
  z.strictObject({
    ...fields,
    network: z.literal('amazon'),
    markets: z.tuple([z.literal('US')]),
    advertiserId: z.null(),
    tag: z.literal('pawandsage21-20'),
  }),
  z.strictObject({
    ...fields,
    network: z.literal('awin'),
    advertiserId: Id.nullable(),
    publisherId: z.literal('3141803'),
    destinationHosts,
  }),
  z.strictObject({ ...partnerFields, network: z.literal('impact') }),
  z.strictObject({ ...partnerFields, network: z.literal('partnerize') }),
  z.strictObject({ ...partnerFields, network: z.literal('cj') }),
]);

function isValidTemplate(merchant) {
  const template = merchant.template;
  const url = parseHttpsUrl(template.baseHref);
  if (!url || url.pathname === '/') return false;
  if (template.style === 'partnerize-path') {
    return merchant.network === 'partnerize' && !/\/(?:pubref|destination):/i.test(url.pathname);
  }
  const { destinationParam, subIdParam } = template;
  if (destinationParam === subIdParam) return false;
  if ([destinationParam, subIdParam].some(param => url.searchParams.getAll(param).length > 1)) return false;
  if (merchant.network === 'impact') return destinationParam === 'u' && subIdParam === 'subId1';
  if (merchant.network === 'cj') return subIdParam === 'sid';
  return true;
}

const Registry = z.record(MerchantKey, Merchant).superRefine((registry, ctx) => {
  const ids = new Set();
  for (const [key, merchant] of Object.entries(registry)) {
    const issue = (field, message) => ctx.addIssue({ code: 'custom', path: [key, field], message });
    const { network, active, advertiserId } = merchant;
    if (network !== networks[key]) issue('network', `Expected ${networks[key]}`);
    if (advertiserId !== null) {
      const id = `${network}:${advertiserId}`;
      if (ids.has(id)) issue('advertiserId', 'Duplicate advertiser ID within this network');
      ids.add(id);
    }
    if (active && network !== 'amazon') {
      if (!advertiserId) issue('advertiserId', 'Active programs require an advertiser ID');
      if (!merchant.markets.length) issue('markets', 'Active programs require a market');
      if (!merchant.destinationHosts.length) issue('destinationHosts', 'Active programs require destination hosts');
      if (network !== 'awin' && !merchant.template) issue('template', 'Active programs require an approved template');
    }
    if (merchant.template && !isValidTemplate(merchant)) issue('template', 'Invalid tracking asset or parameters for this network');
  }
});

export function validateRegistry(data) {
  return Registry.parse(data);
}

const registry = validateRegistry(registryData);
for (const merchant of Object.values(registry)) {
  Object.freeze(merchant.markets);
  if ('destinationHosts' in merchant) Object.freeze(merchant.destinationHosts);
  if ('template' in merchant && merchant.template) Object.freeze(merchant.template);
  Object.freeze(merchant);
}
export const merchants = Object.freeze(registry);

export function getMerchant(key, registry = merchants) {
  return Object.hasOwn(registry, key) ? registry[key] : undefined;
}

export function getActiveMerchants(market, registry = merchants) {
  return Object.entries(registry)
    .filter(([, merchant]) => merchant.active && (!market || merchant.markets.includes(market)))
    .map(([key, merchant]) => ({ key, ...merchant }));
}

export function getRegistryDigest(registry = merchants) {
  // The parser emits fields in schema order, independently of JSON formatting.
  return createHash('sha256').update(JSON.stringify(validateRegistry(registry))).digest('hex');
}
