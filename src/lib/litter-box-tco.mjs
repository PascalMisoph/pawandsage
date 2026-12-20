/** @typedef {import('../data/products/index.mjs').EditorialLitterBox} EditorialLitterBox */

export const DEFAULT_MANUAL_BASELINE = Object.freeze({
  kind: /** @type {const} */ ('manual'),
  slug: 'manual-litter-box',
  label: 'Manual litter box',
  hardwareUsd: 20,
  monthlyLitterPerCatUsd: 30,
  monthlyLinersPerCatUsd: 0,
  assumptionDate: '2026-12-20',
  basis: 'Editable budget estimate for one basic, unlined litter box.',
});

/** @typedef {{ catCount: number, years: number, monthlyLitterPerCatUsd: number | null, monthlyLinersPerCatUsd: number | null, includeExtendedWarranty: boolean }} TcoScenario */
/** @typedef {{ kind: 'manual', slug: string, label: string, hardwareUsd: number, monthlyLitterPerCatUsd: number, monthlyLinersPerCatUsd: number, assumptionDate: string, basis: string }} ManualBaseline */

/** @type {Readonly<TcoScenario>} */
export const DEFAULT_TCO_SCENARIO = Object.freeze({
  catCount: 1,
  years: 3,
  // Null uses catalog rates where available. The manual litter budget also fills gaps in loose litter.
  monthlyLitterPerCatUsd: null,
  monthlyLinersPerCatUsd: null,
  includeExtendedWarranty: false,
});

/** @param {EditorialLitterBox} product */
export function getTcoInputs(product) {
  const { msrp, extendedWarranty, monthlyItems, scenarioCats, coverage } = product.costs;
  const items = monthlyItems.map(item => {
    const packUsd = item.packPrice ? item.packPrice.cents / 100 : null;
    const units = item.unitsPerMonth;
    return {
      key: item.key,
      kind: item.kind,
      optional: item.optional,
      unit: item.unit,
      packUsd,
      unitsPerPack: item.unitsPerPack,
      unitsPerMonth: units,
      monthlyUsd: packUsd === null || units === null ? null : packUsd / item.unitsPerPack * units,
      priceVerifiedOn: item.packPrice?.priceVerifiedOn ?? null,
      priceSourceKey: item.packPrice?.sourceKey ?? null,
      sourceKeys: item.sourceKeys,
      basis: item.basis,
    };
  });

  return {
    kind: /** @type {const} */ ('automatic'),
    slug: product.slug,
    hardwareUsd: msrp ? msrp.cents / 100 : null,
    hardwareSourceKey: msrp?.sourceKey ?? null,
    hardwareVerifiedOn: msrp?.priceVerifiedOn ?? null,
    verifiedHardware: msrp !== null,
    lastVerified: product.lastVerified,
    warrantyMonths: product.policies.warranty?.value.months ?? null,
    warrantySourceKeys: product.policies.warranty?.sourceKeys ?? [],
    extendedWarranty: extendedWarranty && {
      usd: extendedWarranty.price.cents / 100,
      months: extendedWarranty.months,
      sourceKey: extendedWarranty.price.sourceKey,
      priceVerifiedOn: extendedWarranty.price.priceVerifiedOn,
      scope: extendedWarranty.scope,
    },
    // The catalog has no separately priced one-time supply items.
    upfrontConsumablesUsd: 0,
    monthlyItems: items,
    scenarioCats,
    verifiedConsumables: coverage === 'complete' && items.some(item => !item.optional)
      && items.every(item => item.optional || item.monthlyUsd !== null),
  };
}

/** @param {number} amount @param {string} name */
function validateBudget(amount, name) {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError(`${name} must be a finite, nonnegative amount`);
  }
  return amount;
}

/**
 * @param {ReturnType<typeof getTcoInputs> | ManualBaseline} inputs
 * @param {Partial<TcoScenario>} [overrides]
 * @param {number} [years]
 */
export function projectTco(inputs, overrides = {}, years = overrides.years ?? DEFAULT_TCO_SCENARIO.years) {
  const { catCount, monthlyLitterPerCatUsd, monthlyLinersPerCatUsd, includeExtendedWarranty } = {
    ...DEFAULT_TCO_SCENARIO,
    ...overrides,
  };
  if (!Number.isInteger(years) || years < 1 || years > 5) throw new RangeError('Years must be an integer from 1 to 5');
  if (!Number.isSafeInteger(catCount) || catCount < 1) throw new RangeError('Cat count must be a positive integer');

  const manual = inputs.kind === 'manual';
  const requiredItems = manual ? [] : inputs.monthlyItems.filter(item => !item.optional);
  const linerKinds = ['liner', 'carbon-filter'];
  const monthlyFor = (/** @type {typeof requiredItems} */ items) =>
    items.reduce((sum, item) => sum + (item.monthlyUsd ?? 0), 0);
  const usageScale = catCount / (manual ? 1 : inputs.scenarioCats);
  const includedLitter = requiredItems.some(item => item.kind === 'crystal-tray');
  const litterItems = requiredItems.filter(item => item.kind === 'litter');
  const hasCatalogLitter = litterItems.some(item => item.monthlyUsd !== null);
  const linerOverride = !manual && !includedLitter ? monthlyLinersPerCatUsd : null;
  const defaultLitterBudget = manual ? inputs.monthlyLitterPerCatUsd : DEFAULT_MANUAL_BASELINE.monthlyLitterPerCatUsd;
  const litterBudget = validateBudget(monthlyLitterPerCatUsd ?? defaultLitterBudget, 'Monthly litter');
  const linerBudget = validateBudget(linerOverride ?? (manual ? inputs.monthlyLinersPerCatUsd : 0), 'Monthly liners and filters');

  let litterBasis;
  let monthlyLitterUsd;
  if (includedLitter) {
    litterBasis = 'included-in-tray';
    monthlyLitterUsd = 0;
  } else if (manual || monthlyLitterPerCatUsd != null || !hasCatalogLitter) {
    litterBasis = monthlyLitterPerCatUsd != null ? 'user-override' : 'budget';
    monthlyLitterUsd = litterBudget * catCount;
  } else {
    litterBasis = 'catalog-rate';
    monthlyLitterUsd = monthlyFor(litterItems) * usageScale;
  }

  const nonLitterItems = requiredItems.filter(item => item.kind !== 'litter');
  const pricedItems = linerOverride == null ? nonLitterItems : nonLitterItems.filter(item => !linerKinds.includes(item.kind));
  const monthlyConsumablesUsd = monthlyFor(pricedItems) * usageScale + linerBudget * catCount;
  // Coverage tracks listed supplies independently of which rates the estimate uses.
  const missingMonthlyItemKeys = manual ? [] : inputs.monthlyItems
    .filter(item => item.monthlyUsd === null && !(item.optional && item.kind === 'subscription'))
    .filter(item => {
      if (item.kind === 'litter') return litterBasis !== 'user-override' || litterBudget === 0;
      if (linerKinds.includes(item.kind)) return linerBudget === 0;
      return true;
    })
    .map(item => item.key);

  const hardwareUsd = manual ? validateBudget(inputs.hardwareUsd, 'Manual box price') : inputs.hardwareUsd;
  const upfrontConsumablesUsd = manual ? 0 : inputs.upfrontConsumablesUsd;
  const extendedWarrantyUsd = !manual && includeExtendedWarranty ? inputs.extendedWarranty?.usd ?? 0 : 0;
  const monthlyTotalUsd = monthlyLitterUsd + monthlyConsumablesUsd;
  const recurringTotalUsd = monthlyTotalUsd * 12 * years;
  const totalUsd = hardwareUsd === null ? null : hardwareUsd + upfrontConsumablesUsd + extendedWarrantyUsd + recurringTotalUsd;
  const verifiedHardware = !manual && inputs.verifiedHardware;
  const isLowerBound = verifiedHardware && totalUsd !== null && missingMonthlyItemKeys.length > 0;
  const hasCompleteSupplyPricing = totalUsd !== null && !isLowerBound;

  return {
    years, catCount, hardwareUsd, upfrontConsumablesUsd, extendedWarrantyUsd,
    monthlyLitterUsd, monthlyConsumablesUsd, monthlyTotalUsd, recurringTotalUsd, totalUsd,
    monthlyEffectiveUsd: totalUsd === null ? null : totalUsd / (12 * years),
    verifiedHardware, isLowerBound, hasCompleteSupplyPricing,
    usesEstimatedConsumables: manual || !inputs.verifiedConsumables || isLowerBound || usageScale !== 1
      || litterBasis === 'user-override' || litterBasis === 'budget' || linerOverride != null,
    assumptions: {
      litterBasis,
      linerBasis: manual ? 'budget' : linerOverride == null ? 'catalog-rate' : 'user-override',
      usageScale,
      missingMonthlyItemKeys,
    },
  };
}

/**
 * Compare normalized inputs so the browser needs only cost facts.
 * @param {readonly ReturnType<typeof getTcoInputs>[]} inputs
 * @param {Partial<TcoScenario>} scenario
 * @param {ManualBaseline} baseline
 */
export function compareTcoInputs(inputs, scenario = DEFAULT_TCO_SCENARIO, baseline = DEFAULT_MANUAL_BASELINE) {
  const baselineTco = projectTco(baseline, scenario);
  return [...inputs, baseline].map(input => {
    const projection = input.kind === 'manual' ? baselineTco : projectTco(input, scenario);
    return {
      slug: input.slug,
      isBaseline: input.kind === 'manual',
      ...projection,
      deltaVsBaselineUsd: projection.totalUsd === null ? null : projection.totalUsd - /** @type {number} */ (baselineTco.totalUsd),
    };
  }).sort((a, b) => {
    const aGroup = a.totalUsd === null ? 2 : Number(a.isLowerBound);
    const bGroup = b.totalUsd === null ? 2 : Number(b.isLowerBound);
    if (aGroup !== bGroup) return aGroup - bGroup;

    const aTotal = a.totalUsd ?? Infinity;
    const bTotal = b.totalUsd ?? Infinity;
    if (aTotal !== bTotal) return aTotal - bTotal;
    return a.slug < b.slug ? -1 : Number(a.slug > b.slug);
  });
}

/**
 * @param {readonly EditorialLitterBox[]} products
 * @param {Partial<TcoScenario>} scenario
 * @param {ManualBaseline} baseline
 */
export function compareModelsTco(products, scenario = DEFAULT_TCO_SCENARIO, baseline = DEFAULT_MANUAL_BASELINE) {
  return compareTcoInputs(products.map(getTcoInputs), scenario, baseline);
}
