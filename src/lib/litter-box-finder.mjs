/** @typedef {import('../data/products/index.mjs').EditorialLitterBox} EditorialLitterBox */
/**
 * @typedef {'design' | 'suitability' | 'catWeight' | 'floor' | 'dimensions' | 'compatibleLitter' | 'safetySensors' | 'wasteDrawer'} MatchSpec
 * @typedef {Pick<EditorialLitterBox['costs']['monthlyItems'][number], 'kind'>} SupplyKind
 * @typedef {{
 *   slug: string,
 *   specs: { [Key in MatchSpec]: Pick<NonNullable<EditorialLitterBox['specs'][Key]>, 'value'> | null },
 *   costs: { msrp: { cents: number } | null, monthlyItems: readonly SupplyKind[] }
 * }} FinderProduct
 */

export const DESIGN_LABELS = Object.freeze({
  'open-top': 'Open-top',
  'enclosed-globe': 'Enclosed globe',
  'enclosed-drum': 'Enclosed drum',
  rake: 'Rake',
});

export const LITTER_LABELS = Object.freeze({
  'clumping-clay': 'Clumping clay',
  'silica-crystal': 'Silica crystal (non-clumping)',
  'plant-tofu': 'Plant, tofu, or mixed clumping',
});

export const FINDER_SORT_LABELS = Object.freeze({
  fit: 'Best household fit',
  price: 'Lowest base price',
  capacity: 'Highest household capacity',
  drawer: 'Largest waste drawer',
  features: 'Documented odor and sensor features',
});

export const MISSING_FIELD_LABELS = Object.freeze({
  'specs.suitability.value.maxRecommendedCats': 'recommended household cat limit',
  'specs.catWeight.value.minAutoCycleLb': 'minimum weight for automatic cycling',
  'specs.catWeight.value.maxRecommendedLb': 'maximum recommended cat weight',
  'specs.catWeight.value.minAutoCycleAgeMonths': 'minimum age for automatic cycling',
  'specs.design': 'box design',
  'specs.compatibleLitter': 'compatibility with your litter type',
  'specs.floor': 'floor requirements',
  'costs.msrp': 'US base price',
  'specs.dimensions.value.widthIn': 'body width',
  'specs.dimensions.value.depthIn': 'body depth',
});

const SHORT_MISSING_NOTES = Object.freeze({
  'specs.suitability.value.maxRecommendedCats': 'Cat limit not listed by brand',
  'specs.catWeight.value.minAutoCycleLb': 'Weight limit not listed by brand',
  'specs.catWeight.value.maxRecommendedLb': 'Weight limit not listed by brand',
  'specs.catWeight.value.minAutoCycleAgeMonths': 'Cycling age not listed by brand',
  'specs.design': 'Box style not listed by brand',
  'specs.compatibleLitter': 'Litter type not listed by brand',
  'specs.floor': 'Floor requirements not listed by brand',
  'costs.msrp': 'Price not listed by brand',
  'specs.dimensions.value.widthIn': 'Width not listed by brand',
  'specs.dimensions.value.depthIn': 'Depth not listed by brand',
});

/**
 * @typedef {object} FinderCriteria
 * @property {number} [cats] Number of cats sharing one box
 * @property {number} [lightestCatLb]
 * @property {number} [heaviestCatLb]
 * @property {number} [youngestCatMonths]
 * @property {'any' | 'open-top' | 'enclosed'} [entry]
 * @property {'any' | keyof typeof LITTER_LABELS} [litter]
 * @property {'any' | 'hard-floor' | 'carpet'} [floor]
 * @property {number} [maxBudgetUsd]
 * @property {'under' | 'at-most'} [budgetMode] Custom budgets default to an inclusive maximum
 * @property {number} [maxWidthIn] Body width, with installation clearance reserved separately
 * @property {number} [maxDepthIn] Body depth, with installation clearance reserved separately
 * @property {keyof typeof FINDER_SORT_LABELS} [sort]
 */

/** @typedef {keyof typeof MISSING_FIELD_LABELS} MissingField */
/**
 * @template {FinderProduct} [Product=FinderProduct]
 * @typedef {object} FinderResult
 * @property {Product} product
 * @property {'confirmed' | 'uncertain' | 'excluded'} status
 * @property {string[]} reasons Verified passes, or all verified failures for an excluded model
 * @property {string[]} warnings Maker instructions or qualifications
 * @property {MissingField[]} missingFields
 */

// Match the named materials in the catalog. Generic clumping guidance does
// not establish support for a particular clumping material or granule size.
const litterTypes = new Map([
  ['Standard-weight clumping clay litter', 'clumping-clay'],
  ['Clumping clay litter', 'clumping-clay'],
  ['Clumping mineral or clay litter with the fine sifter', 'clumping-clay'],
  ['PetSafe ScoopFree crystal litter trays', 'silica-crystal'],
  ['Tofu or mixed clumping litter with long-pellet sifter', 'plant-tofu'],
  ['Clumping tofu or mixed litter with the standard sifter', 'plant-tofu'],
  ['Fast-clumping, scoopable litter', 'unspecified-clumping'],
  ['Small-grained clumping litter with round-hole sifter', 'unspecified-clumping'],
]);

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2,
});

/** @param {number} dollars */
export function formatUsd(dollars) {
  return usd.format(dollars);
}

/** @param {NonNullable<EditorialLitterBox['specs']['catWeight']>['value']} weight */
function requiresOverSixMonths(weight) {
  // The numeric cutoff is shared by makers stating "under six months"
  // and makers whose instructions explicitly require "older than six months".
  return weight.minAutoCycleAgeMonths === 6 && /\bolder than (?:6|six) months\b/i.test(weight.restrictions);
}

/** @param {NonNullable<EditorialLitterBox['specs']['catWeight']>['value'] | undefined} weight */
export function minimumAgeLabel(weight) {
  const months = weight?.minAutoCycleAgeMonths;
  if (months == null) return null;
  return requiresOverSixMonths(weight) ? `Over ${months} mo` : `${months} mo or older`;
}

/** @template {SupplyKind} Item @param {{ costs: { monthlyItems: readonly Item[] } }} product */
export function documentedOdorSupplies(product) {
  return product.costs.monthlyItems.filter(item => item.kind === 'carbon-filter' || item.kind === 'odor-supply');
}

/** @template {FinderProduct} Product @param {Product} product @param {FinderCriteria} criteria @returns {FinderResult<Product>} */
function checkLitterBox(product, criteria) {
  const { specs, costs } = product;
  const suitability = specs.suitability?.value;
  const weight = specs.catWeight?.value;
  const floor = specs.floor?.value;
  const dimensions = specs.dimensions?.value;
  /** @type {string[]} */
  const passed = [];
  /** @type {string[]} */
  const failed = [];
  /** @type {string[]} */
  const warnings = [];
  /** @type {MissingField[]} */
  const missingFields = [];

  /**
   * @template Value
   * @param {MissingField} field
   * @param {Value | null | undefined} value
   * @param {(value: Value) => boolean} meets
   * @param {(value: Value, matches: boolean) => string} explain
   */
  function check(field, value, meets, explain) {
    if (value == null) {
      missingFields.push(field);
      return;
    }
    const matches = meets(value);
    (matches ? passed : failed).push(explain(value, matches));
  }

  const {
    cats, lightestCatLb, heaviestCatLb, youngestCatMonths, entry, litter, floor: floorPreference,
    maxBudgetUsd, maxWidthIn, maxDepthIn,
  } = criteria;
  if (cats !== undefined) {
    check('specs.suitability.value.maxRecommendedCats', suitability?.maxRecommendedCats,
      limit => cats <= limit,
      (limit, matches) => `Maker recommends up to ${limit} ${limit === 1 ? 'cat' : 'cats'}${matches ? '.' : ` for one box. You entered ${cats}.`}`);
    if (suitability?.maxRecognizedCats != null) {
      warnings.push(`The maker lists ${suitability.maxRecognizedCats} recognition profiles. Household capacity is a separate specification.`);
    } else if (suitability?.maxRecommendedCats === null) {
      warnings.push(suitability.notes);
    }
  }

  // A single entered weight can contradict either end of the maker's range.
  const lightest = lightestCatLb ?? heaviestCatLb;
  const heaviest = heaviestCatLb ?? lightestCatLb;
  if (lightest !== undefined && heaviest !== undefined) {
    check('specs.catWeight.value.minAutoCycleLb', weight?.minAutoCycleLb,
      limit => lightest >= limit,
      (limit, matches) => `${lightest} lb is ${matches ? 'at or above' : 'below'} the ${limit} lb minimum for automatic cycling.`);
    check('specs.catWeight.value.maxRecommendedLb', weight?.maxRecommendedLb,
      limit => heaviest <= limit,
      (limit, matches) => `${heaviest} lb is ${matches ? 'at or below' : 'above'} the maker’s ${limit} lb recommended maximum.`);
  }

  if (youngestCatMonths !== undefined) {
    const exclusive = weight && requiresOverSixMonths(weight);
    check('specs.catWeight.value.minAutoCycleAgeMonths', weight?.minAutoCycleAgeMonths,
      limit => exclusive ? youngestCatMonths > limit : youngestCatMonths >= limit,
      (limit, matches) => `Automatic cycling is for cats ${exclusive ? `older than ${limit} months` : `${limit} months or older`}. ${youngestCatMonths} mo ${matches ? 'meets' : 'falls short of'} that requirement.`);
  }
  if (weight && (lightest !== undefined || youngestCatMonths !== undefined)) warnings.push(weight.restrictions);

  if (entry && entry !== 'any') {
    check('specs.design', specs.design?.value,
      design => entry === 'open-top' ? design === 'open-top' : design === 'enclosed-globe' || design === 'enclosed-drum',
      (design, matches) => `${DESIGN_LABELS[design]} design${matches ? '.' : ` differs from your ${entry} preference.`}`);
  }

  if (litter && litter !== 'any') {
    const descriptions = specs.compatibleLitter?.value;
    const namedMatch = descriptions?.find(description => litterTypes.get(description) === litter);
    const genericClumping = descriptions?.find(description => litterTypes.get(description) === 'unspecified-clumping');
    if (namedMatch) {
      passed.push(`The maker lists “${namedMatch}” as compatible.`);
    } else if (!descriptions || (genericClumping && litter !== 'silica-crystal')) {
      missingFields.push('specs.compatibleLitter');
      if (genericClumping) warnings.push(`Maker specifies “${genericClumping}.” Confirm your exact litter with the maker.`);
    } else {
      failed.push(`You selected ${LITTER_LABELS[litter].toLowerCase()}. The maker’s litter instructions list ${descriptions.join(' · ')}.`);
    }
  }

  const filterFloor = floorPreference && floorPreference !== 'any';
  if (filterFloor) {
    check('specs.floor', floor?.hardLevelRequired,
      required => floorPreference === 'hard-floor' || !required,
      (required, matches) => matches
        ? `${floorPreference === 'hard-floor' ? 'A level hard floor' : 'Carpet or rug'} meets the documented floor requirement.`
        : 'The maker requires a hard, level floor for this model. You selected carpet or rug.');
  }
  if (floor && (filterFloor || maxWidthIn !== undefined || maxDepthIn !== undefined)) warnings.push(floor.notes);

  if (maxBudgetUsd !== undefined) {
    const under = criteria.budgetMode === 'under';
    check('costs.msrp', costs.msrp,
      price => under ? price.cents / 100 < maxBudgetUsd : price.cents / 100 <= maxBudgetUsd,
      (price, matches) => `US base price ${formatUsd(price.cents / 100)} ${matches ? 'fits' : 'misses'} your ${under ? 'under-' : ''}${formatUsd(maxBudgetUsd)} budget.`);
  }

  for (const [axis, limit] of /** @type {const} */ ([['width', maxWidthIn], ['depth', maxDepthIn]])) {
    if (limit === undefined) continue;
    check(`specs.dimensions.value.${axis}In`, dimensions?.[`${axis}In`],
      size => size <= limit,
      (size, matches) => `Body ${axis} of ${size} in ${matches ? 'fits within' : 'exceeds'} your ${limit} in limit.`);
  }

  return {
    product,
    status: failed.length ? 'excluded' : missingFields.length ? 'uncertain' : 'confirmed',
    reasons: failed.length ? failed : passed,
    warnings,
    missingFields,
  };
}

const statusOrder = { confirmed: 0, uncertain: 1, excluded: 2 };

/** @param {FinderResult} result @param {FinderCriteria['sort']} sort */
function sortValue({ product, missingFields }, sort) {
  switch (sort) {
    case 'price': return product.costs.msrp?.cents ?? Infinity;
    case 'capacity': return -(product.specs.suitability?.value.maxRecommendedCats ?? -Infinity);
    case 'drawer': return -(product.specs.wasteDrawer?.value.liters ?? -Infinity);
    case 'features': return -(
      Number(Boolean(product.specs.safetySensors)) + Number(documentedOdorSupplies(product).length > 0)
    );
    default: return missingFields.length;
  }
}

/** @template {FinderProduct} Product @param {readonly Product[]} products @param {FinderCriteria} criteria @returns {FinderResult<Product>[]} */
export function matchLitterBoxes(products, criteria) {
  return products.map(product => checkLitterBox(product, criteria)).sort((a, b) => {
    const status = statusOrder[a.status] - statusOrder[b.status];
    if (status) return status;
    const preference = sortValue(a, criteria.sort) - sortValue(b, criteria.sort);
    if (preference) return preference;
    return a.product.slug < b.product.slug ? -1 : Number(a.product.slug > b.product.slug);
  });
}

/** @param {FinderProduct} product */
export function factHighlights({ specs }) {
  const cats = specs.suitability?.value.maxRecommendedCats;
  const weight = specs.catWeight?.value;
  const min = weight?.minAutoCycleLb;
  const max = weight?.maxRecommendedLb;
  const age = weight?.minAutoCycleAgeMonths;
  const highlights = [];

  if (cats != null) highlights.push(`Up to ${catCount(cats)}`);
  if (min != null && max != null && min !== max) {
    highlights.push(`Cats ${min}–${max} lb`);
  } else if (min != null && min === max) {
    highlights.push(`Cats at ${min} lb`);
  } else if (max != null) {
    highlights.push(`Max cat weight ${max} lb`);
  } else if (min != null) {
    highlights.push(`Min. cycling weight ${min} lb`);
  }
  if (weight && age != null) {
    highlights.push(requiresOverSixMonths(weight) ? `Kittens over ${age} mo` : `Kittens ${age} mo+`);
  }
  return highlights;
}

/** @param {number} cats */
function catCount(cats) {
  return `${cats} ${cats === 1 ? 'cat' : 'cats'}`;
}

/** @param {FinderProduct} product @param {FinderCriteria} criteria */
function firstMissReason(product, criteria) {
  const { specs, costs } = product;
  const { cats, maxBudgetUsd, budgetMode, entry, youngestCatMonths, lightestCatLb, heaviestCatLb, litter, floor,
    maxWidthIn, maxDepthIn } = criteria;
  /** @param {FinderCriteria} pick */
  const misses = pick => checkLitterBox(product, pick).status === 'excluded';

  const catLimit = specs.suitability?.value.maxRecommendedCats;
  if (catLimit != null && misses({ cats })) return `Recommended for up to ${catCount(catLimit)}`;

  if (maxBudgetUsd !== undefined && costs.msrp && misses({ maxBudgetUsd, budgetMode })) {
    const budget = formatUsd(maxBudgetUsd);
    return costs.msrp.cents / 100 === maxBudgetUsd ? `At ${budget} budget limit` : `Over ${budget} budget`;
  }

  const design = specs.design?.value;
  if (design && misses({ entry })) {
    if (design === 'rake') return 'Rake-style tray';
    return design === 'open-top' ? 'Open-top design' : 'Enclosed design';
  }

  const weight = specs.catWeight?.value;
  if (weight && weight.minAutoCycleAgeMonths != null && misses({ youngestCatMonths })) {
    const age = weight.minAutoCycleAgeMonths;
    return youngestCatMonths === age ? `Automatic cycling after ${age} mo` : `Not for kittens under ${age} mo`;
  }
  const lightest = lightestCatLb ?? heaviestCatLb;
  const heaviest = heaviestCatLb ?? lightestCatLb;
  if (weight?.minAutoCycleLb != null && lightest !== undefined && lightest < weight.minAutoCycleLb) {
    return `Min. cycling weight ${weight.minAutoCycleLb} lb`;
  }
  if (weight?.maxRecommendedLb != null && heaviest !== undefined && heaviest > weight.maxRecommendedLb) {
    return `Max cat weight ${weight.maxRecommendedLb} lb`;
  }

  if (misses({ litter })) return "Doesn't list your litter type";
  if (misses({ floor })) return 'Needs a hard floor';
  if (misses({ maxWidthIn })) return `${specs.dimensions?.value.widthIn} in wide`;
  if (misses({ maxDepthIn })) return `${specs.dimensions?.value.depthIn} in deep`;
  return "Doesn't match your picks";
}

const LITTER_HIGHLIGHTS = Object.freeze({
  'clumping-clay': 'Takes clumping clay',
  'silica-crystal': 'Uses crystal trays',
  'plant-tofu': 'Takes tofu or mixed litter',
});

/**
 * @param {FinderResult} result
 * @param {FinderCriteria} criteria
 * @returns {{ highlights: string[], note: string | null, missReason: string | null }}
 */
export function summarizeFit(result, criteria) {
  const { product, status, missingFields, reasons } = result;
  if (status === 'excluded') {
    return { highlights: [], note: null, missReason: firstMissReason(product, criteria) };
  }
  if (!reasons.length && !missingFields.length) {
    return { highlights: factHighlights(product), note: null, missReason: null };
  }

  const { cats, maxBudgetUsd, budgetMode, entry, youngestCatMonths, lightestCatLb, heaviestCatLb, litter, floor,
    maxWidthIn, maxDepthIn } = criteria;
  /** @param {MissingField} field */
  const hasSpec = field => !missingFields.includes(field);
  const lightest = lightestCatLb ?? heaviestCatLb;
  const heaviest = heaviestCatLb ?? lightestCatLb;
  const weightRange = lightest === heaviest ? lightest : `${lightest}–${heaviest}`;
  const highlights = [
    cats !== undefined && hasSpec('specs.suitability.value.maxRecommendedCats') ? `Fits ${catCount(cats)}` : null,
    maxBudgetUsd !== undefined && hasSpec('costs.msrp')
      ? `${budgetMode === 'under' ? 'Under' : 'At most'} ${formatUsd(maxBudgetUsd)}` : null,
    youngestCatMonths !== undefined && hasSpec('specs.catWeight.value.minAutoCycleAgeMonths')
      ? `Automatic cycling at ${youngestCatMonths} mo` : null,
    lightest !== undefined && hasSpec('specs.catWeight.value.minAutoCycleLb') && hasSpec('specs.catWeight.value.maxRecommendedLb')
      ? `Fits ${weightRange} lb cats` : null,
    entry && entry !== 'any' && hasSpec('specs.design') ? (entry === 'enclosed' ? 'Enclosed design' : 'Open-top design') : null,
    litter && litter !== 'any' && hasSpec('specs.compatibleLitter') ? LITTER_HIGHLIGHTS[litter] : null,
    floor && floor !== 'any' && hasSpec('specs.floor') ? (floor === 'carpet' ? 'Works on carpet' : 'Works on a hard floor') : null,
    maxWidthIn !== undefined && hasSpec('specs.dimensions.value.widthIn') ? `Fits within ${maxWidthIn} in width` : null,
    maxDepthIn !== undefined && hasSpec('specs.dimensions.value.depthIn') ? `Fits within ${maxDepthIn} in depth` : null,
  ].filter(highlight => highlight !== null).slice(0, 3);

  return { highlights, note: SHORT_MISSING_NOTES[missingFields[0]] ?? null, missReason: null };
}
