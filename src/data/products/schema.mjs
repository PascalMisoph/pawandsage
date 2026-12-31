import { z } from 'zod';
import { offerSchema } from '../../lib/affiliate-links.mjs';
import { getMerchant, Https, Key, merchants, parseHttpsUrl, Text } from '../../lib/merchants.mjs';
import { TUFT_AND_PAW_PROMO } from '../../lib/promos.mjs';

const DateOnly = z.iso.date();
const Positive = z.number().positive();
const NonNegative = z.number().nonnegative();
const Count = z.int().positive();
const Source = z.strictObject({ key: Key, url: Https, checkedOn: DateOnly });
const SourceKeys = z.array(Key).min(1);

/** @template {z.ZodType} Value @param {Value} value */
function fact(value) {
  return z.strictObject({ value, sourceKeys: SourceKeys }).nullable();
}

const Price = z.strictObject({
  currency: z.literal('USD'), cents: z.int().nonnegative(),
  priceVerifiedOn: DateOnly, sourceKey: Key,
  basis: Text.optional(),
});
const channelTerms = { scope: Text, terms: Text };
const RunningItem = z.strictObject({
  key: Key,
  kind: z.enum(['liner', 'carbon-filter', 'litter', 'crystal-tray', 'odor-supply', 'subscription']),
  unit: z.enum(['each', 'lb', 'month']), unitsPerPack: Positive,
  packPrice: Price.nullable(), unitsPerMonth: NonNegative.nullable(),
  basis: Text, optional: z.boolean(), sourceKeys: SourceKeys,
});

export const litterBoxFactsSchema = z.strictObject({
  slug: Key, brand: Text, model: Text, variant: Text.optional(),
  category: z.literal('automatic-litter-box'), releaseYear: fact(z.int().min(1900)),
  status: z.enum(['current', 'announced', 'discontinued', 'unconfirmed']),
  sources: z.array(Source).min(1), lastVerified: DateOnly,
  testingStatus: z.enum(['research-based', 'hands-on']),
  testEvidence: z.strictObject({ testedOn: DateOnly, notesUrl: Https }).optional(),
  specs: z.strictObject({
    design: fact(z.enum(['open-top', 'enclosed-globe', 'enclosed-drum', 'rake'])),
    dimensions: fact(z.strictObject({ widthIn: Positive, depthIn: Positive, heightIn: Positive })),
    unitWeightLb: fact(Positive),
    entry: fact(z.strictObject({
      widthIn: Positive.nullable(), heightIn: Positive.nullable(),
      stepIn: NonNegative.nullable(), innerGlobeHeightIn: Positive.nullable(),
    })),
    noise: fact(z.strictObject({
      db: NonNegative, weighting: z.enum(['A', 'C', 'unspecified']),
      basis: Text, distanceM: Positive.nullable(),
    })),
    wasteDrawer: fact(z.strictObject({
      liters: Positive.nullable(), claimedDays: Positive.nullable(), catsForClaim: Count.nullable(),
    })),
    suitability: fact(z.strictObject({
      maxRecommendedCats: Count.nullable(), maxRecognizedCats: Count.nullable(), notes: Text,
    })),
    catWeight: fact(z.strictObject({
      minAutoCycleLb: Positive.nullable(), maxRecommendedLb: Positive.nullable(),
      minSensorLb: Positive.nullable(), maxSensorLb: Positive.nullable(),
      minAutoCycleAgeMonths: Count.nullable(), restrictions: Text,
    })),
    floor: fact(z.strictObject({ hardLevelRequired: z.boolean(), notes: Text })),
    connectivity: fact(z.strictObject({ app: Text.nullable(), wifiGHz: z.array(z.literal([2.4, 5])) })),
    safetySensors: fact(z.array(Text).min(1)),
    compatibleLitter: fact(z.array(Text).min(1)),
  }),
  policies: z.strictObject({
    warranty: fact(z.strictObject({ months: Count, ...channelTerms })),
    trial: fact(z.strictObject({ days: z.int().nonnegative(), ...channelTerms })),
    returns: fact(z.strictObject({
      days: z.int().nonnegative(), returnShipping: z.enum(['buyer', 'seller', 'varies', 'unknown']),
      ...channelTerms,
    })),
  }),
  costs: z.strictObject({
    msrp: Price.nullable(),
    extendedWarranty: z.strictObject({ months: Count, price: Price, scope: Text }).nullable(),
    scenarioCats: Count, coverage: z.enum(['complete', 'partial']),
    monthlyItems: z.array(RunningItem),
  }),
});

const Catalog = z.array(z.strictObject({
  facts: litterBoxFactsSchema,
  offers: z.array(offerSchema),
  unavailableLabel: Text.optional(),
})).min(1);
const supportedPromoKeys = new Set(TUFT_AND_PAW_PROMO.offers.map(({ key }) => key));

/** @typedef {(path: (string | number)[], message: string) => void} Issue */
/** @param {z.infer<typeof litterBoxFactsSchema>} facts @param {Issue} issue */
function checkFacts(facts, issue) {
  const { sources, lastVerified, releaseYear, testingStatus, testEvidence, specs, policies, costs } = facts;
  const sourcesByKey = new Map();
  for (const [index, source] of sources.entries()) {
    if (sourcesByKey.has(source.key)) issue(['sources', index, 'key'], `Duplicate source key ${source.key}`);
    sourcesByKey.set(source.key, source);
    if (source.checkedOn > lastVerified) issue(['sources', index, 'checkedOn'], 'Source check is after lastVerified');
  }

  /** @param {string} key @param {(string | number)[]} path */
  function checkSource(key, path) {
    const source = sourcesByKey.get(key);
    if (!source) issue(path, `Unknown source key ${key}`);
    return source;
  }

  /** @param {readonly string[] | undefined} keys @param {(string | number)[]} path */
  function checkSourceKeys(keys, path) {
    keys?.forEach((key, index) => checkSource(key, [...path, 'sourceKeys', index]));
  }

  /** @param {z.infer<typeof Price> | null} price @param {(string | number)[]} path */
  function checkPrice(price, path) {
    if (!price) return;
    const source = checkSource(price.sourceKey, [...path, 'sourceKey']);
    if (source && price.priceVerifiedOn > source.checkedOn) {
      issue([...path, 'priceVerifiedOn'], 'Price check is after the source check');
    }
  }

  checkSourceKeys(releaseYear?.sourceKeys, ['releaseYear']);
  for (const [section, fields] of Object.entries({ specs, policies })) {
    for (const [name, field] of Object.entries(fields)) {
      checkSourceKeys(field?.sourceKeys, [section, name]);
    }
  }

  if (testingStatus === 'hands-on' && !testEvidence) issue(['testEvidence'], 'Hands-on facts require dated test evidence');
  if (testEvidence && testEvidence.testedOn > lastVerified) issue(['testEvidence', 'testedOn'], 'Test is after lastVerified');
  if (releaseYear && ['current', 'discontinued'].includes(facts.status) && releaseYear.value > Number(lastVerified.slice(0, 4))) {
    issue(['releaseYear', 'value'], 'Release year is after lastVerified for a released product');
  }

  const weight = specs.catWeight?.value;
  if (weight) {
    const ranges = /** @type {const} */ ([['minAutoCycleLb', 'maxRecommendedLb'], ['minSensorLb', 'maxSensorLb']]);
    for (const [min, max] of ranges) {
      if (weight[min] !== null && weight[max] !== null && weight[min] > weight[max]) {
        issue(['specs', 'catWeight', 'value', min], `Minimum exceeds ${max}`);
      }
    }
  }
  const drawer = specs.wasteDrawer?.value;
  if (drawer?.catsForClaim != null && drawer.claimedDays === null) {
    issue(['specs', 'wasteDrawer', 'value', 'catsForClaim'], 'A cat count for the drawer claim requires claimedDays');
  }
  const recommendedCats = specs.suitability?.value.maxRecommendedCats;
  if (drawer?.catsForClaim != null && recommendedCats != null && drawer.catsForClaim > recommendedCats) {
    issue(['specs', 'wasteDrawer', 'value', 'catsForClaim'], 'Drawer claim exceeds the recommended cat count');
  }

  checkPrice(costs.msrp, ['costs', 'msrp']);
  if (costs.extendedWarranty) checkPrice(costs.extendedWarranty.price, ['costs', 'extendedWarranty', 'price']);
  const monthlyKeys = new Set();
  for (const [index, item] of costs.monthlyItems.entries()) {
    const path = ['costs', 'monthlyItems', index];
    if (monthlyKeys.has(item.key)) issue([...path, 'key'], `Duplicate monthly item key ${item.key}`);
    monthlyKeys.add(item.key);
    checkSourceKeys(item.sourceKeys, path);
    checkPrice(item.packPrice, [...path, 'packPrice']);
  }
  if (costs.coverage === 'complete') {
    const requiredItems = costs.monthlyItems.filter(item => !item.optional);
    if (!costs.msrp || !requiredItems.length || requiredItems.some(item => !item.packPrice || item.unitsPerMonth === null)) {
      issue(['costs', 'coverage'], 'Complete coverage requires the device price and documented prices and usage for required supplies');
    }
  }
}

/** @param {unknown} data */
export function validateLitterBoxCatalog(data, registry = merchants) {
  return Catalog.superRefine((products, ctx) => {
    const productSlugs = new Set();
    const offerKeys = new Set();
    const productByTarget = new Map();
    for (const [index, { facts, offers }] of products.entries()) {
      if (productSlugs.has(facts.slug)) {
        ctx.addIssue({ code: 'custom', path: [index, 'facts', 'slug'], message: `Duplicate product slug ${facts.slug}` });
      }
      productSlugs.add(facts.slug);
      checkFacts(facts, (path, message) => ctx.addIssue({ code: 'custom', path: [index, 'facts', ...path], message }));

      for (const [offerIndex, { key, merchantKey, market, target, promoKey }] of offers.entries()) {
        /** @type {Issue} */
        const issue = (path, message) => ctx.addIssue({ code: 'custom', path: [index, 'offers', offerIndex, ...path], message });
        if (offerKeys.has(key)) issue(['key'], `Duplicate offer key ${key}`);
        offerKeys.add(key);

        const merchant = getMerchant(merchantKey, registry);
        if (!merchant) {
          issue(['merchantKey'], `Unknown merchant key ${merchantKey}`);
          continue;
        }
        if (!merchant.markets.includes(market)) issue(['market'], `Unsupported market for ${merchantKey}`);
        if ((merchant.network === 'amazon' ? 'asin' : 'brand') !== target.kind) {
          issue(['target', 'kind'], `Incompatible target kind for ${merchantKey}`);
        }
        if (promoKey && (merchantKey !== 'tuft-and-paw' || market !== 'US' || !supportedPromoKeys.has(promoKey))) {
          issue(['promoKey'], `Unknown or incompatible promotion ${promoKey}`);
        }

        const identifiers = target.kind === 'asin' ? [['asin', target.asin]] : [['canonicalUrl', target.canonicalUrl]];
        if (target.kind === 'brand') {
          const url = parseHttpsUrl(target.canonicalUrl);
          if (url && !merchant.destinationHosts?.includes(url.hostname)) issue(['target', 'canonicalUrl'], `Unapproved destination host for ${merchantKey}`);
          if (url?.pathname === '/' && !url.search) issue(['target', 'canonicalUrl'], 'Expected an exact product destination');
          if (target.sku) identifiers.push(['sku', target.sku]);
        }
        for (const [field, value] of identifiers) {
          const identity = JSON.stringify([merchantKey, field, value]);
          const existing = productByTarget.get(identity);
          if (existing && existing !== facts.slug) issue(['target', field], `Target already belongs to ${existing}`);
          productByTarget.set(identity, facts.slug);
        }
      }
    }
  }).parse(data);
}
