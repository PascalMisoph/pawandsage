import { compareModelsTco, DEFAULT_MANUAL_BASELINE, DEFAULT_TCO_SCENARIO } from './litter-box-tco.mjs';

/** @typedef {import('../data/products/index.mjs').EditorialLitterBox} EditorialLitterBox */
/** @typedef {import('./litter-box-tco.mjs').TcoScenario} TcoScenario */

export const MARKET_REPORT_AS_OF = '2026-12-20';
export const TESTING_DISCLOSURE = 'Spec, pricing, and policy analysis based on verified manufacturer and retailer data. Paw & Sage has not hands-on tested these units.';

const horizons = [1, 3, 5];
const catCounts = [1, 2];
const coverageFields = [
  'MSRP', 'Design', 'Dimensions', 'Safety sensors', 'Minimum auto-cycle weight', 'Minimum auto-cycle age',
  'Maximum recommended weight', 'Maximum recommended cats', 'Litter compatibility', 'Warranty', 'Trial', 'Returns',
];

/** @param {readonly (number | null)[]} values @param {number} sampleSize */
function distribution(values, sampleSize) {
  const known = values.filter(value => value !== null).sort((a, b) => a - b);
  const knownCount = known.length;
  const middle = Math.floor(knownCount / 2);
  return {
    knownCount,
    sampleSize,
    min: known[0] ?? null,
    max: known.at(-1) ?? null,
    median: knownCount ? (known[Math.floor((knownCount - 1) / 2)] + known[middle]) / 2 : null,
    mean: knownCount ? known.reduce((sum, value) => sum + value, 0) / knownCount : null,
  };
}

/** @param {readonly { slug: string, value: string | null }[]} rows @param {readonly { key: string, label: string }[]} groups */
function split(rows, groups) {
  const knownCount = rows.filter(row => row.value !== null).length;
  return {
    knownCount,
    sampleSize: rows.length,
    groups: groups.map(group => {
      const modelSlugs = rows.filter(row => row.value === group.key).map(row => row.slug);
      return {
        ...group,
        modelSlugs,
        count: modelSlugs.length,
        percentOfKnown: knownCount ? 100 * modelSlugs.length / knownCount : null,
      };
    }),
    unknownModelSlugs: rows.filter(row => row.value === null).map(row => row.slug),
  };
}

/** @param {string} description */
function sensorType(description) {
  if (/\bweight sensors?\b/i.test(description)) return 'Weight sensors';
  if (/\binfrared sensors?\b/i.test(description)) return 'Infrared sensors';
  return description;
}

/** @param {EditorialLitterBox} product */
function supplyCompatibility(product) {
  const litter = product.specs.compatibleLitter;
  const descriptions = litter?.value ?? [];
  const standardClumping = descriptions.some(value => /standard-weight clumping|clumping clay|fast-clumping, scoopable|small-grained clumping|clumping tofu/i.test(value));
  const brandTray = descriptions.some(value => /crystal litter trays/i.test(value));
  const genericBag = product.costs.monthlyItems.find(item =>
    item.kind === 'liner' && /allows any bag that fits/i.test(item.basis));

  return {
    litterType: standardClumping ? 'standard-clumping' : brandTray ? 'proprietary-tray' : null,
    wasteType: genericBag ? 'standard-bag' : brandTray ? 'proprietary-tray' : null,
    litterSourceKeys: litter?.sourceKeys ?? [],
    wasteSourceKeys: genericBag?.sourceKeys ?? (brandTray ? litter?.sourceKeys : null) ?? [],
  };
}

/**
 * Build a dated snapshot from editorial facts. Missing values stay null and are excluded from distributions.
 * @param {readonly EditorialLitterBox[]} products
 * @param {Partial<TcoScenario>} scenario
 * @param {string} asOf
 */
export function buildMarketReport(products, scenario = DEFAULT_TCO_SCENARIO, asOf = MARKET_REPORT_AS_OF) {
  const sampleSize = products.length;
  const dates = products.map(product => product.lastVerified).sort();
  const costScenario = {
    monthlyLitterPerCatUsd: scenario.monthlyLitterPerCatUsd ?? DEFAULT_TCO_SCENARIO.monthlyLitterPerCatUsd,
    monthlyLinersPerCatUsd: scenario.monthlyLinersPerCatUsd ?? DEFAULT_TCO_SCENARIO.monthlyLinersPerCatUsd,
    includeExtendedWarranty: scenario.includeExtendedWarranty ?? DEFAULT_TCO_SCENARIO.includeExtendedWarranty,
  };
  const tcoByCatCount = catCounts.map(catCount => ({
    catCount,
    horizons: horizons.map(years => {
      const projections = compareModelsTco(products, { ...costScenario, catCount, years });
      return {
        years,
        baselineUsd: projections.find(row => row.isBaseline)?.totalUsd ?? null,
        models: new Map(projections.filter(row => !row.isBaseline).map(row => [row.slug, row])),
      };
    }),
  }));

  const models = products.map(product => {
    const { slug, brand, model, variant, lastVerified, specs, policies, costs } = product;
    const msrpUsd = costs.msrp ? costs.msrp.cents / 100 : null;
    const size = specs.catWeight?.value;
    const knownFields = [msrpUsd, specs.design, specs.dimensions, specs.safetySensors,
      size?.minAutoCycleLb, size?.minAutoCycleAgeMonths, size?.maxRecommendedLb,
      specs.suitability?.value.maxRecommendedCats, specs.compatibleLitter,
      policies.warranty, policies.trial, policies.returns];

    return {
      slug, brand, model, variant: variant ?? null, lastVerified, specs, policies, costs, msrpUsd,
      knownFieldCount: knownFields.filter(value => value != null).length,
      supplyCompatibility: supplyCompatibility(product),
      sources: product.sources.map(source => ({ ...source, title: source.key.replaceAll('-', ' ') })),
      tco: tcoByCatCount.map(({ catCount, horizons }) => ({
        catCount,
        horizons: horizons.map(({ years, models }) => {
          const projection = models.get(slug);
          return {
            years,
            totalUsd: projection?.totalUsd ?? null,
            isLowerBound: projection?.isLowerBound ?? false,
            hasCompleteSupplyPricing: projection?.hasCompleteSupplyPricing ?? false,
            recurringUsd: projection?.recurringTotalUsd ?? null,
            deltaVsBaselineUsd: projection?.deltaVsBaselineUsd ?? null,
            missingMonthlyItemKeys: projection?.assumptions.missingMonthlyItemKeys ?? [],
          };
        }),
      })),
    };
  });

  const priceTiers = split(models.map(({ slug, msrpUsd }) => ({
    slug,
    value: msrpUsd === null ? null : msrpUsd < 400 ? 'under-400' : msrpUsd < 600 ? '400-to-under-600' : '600-plus',
  })), [
    { key: 'under-400', label: 'Under $400' },
    { key: '400-to-under-600', label: '$400–$599.99' },
    { key: '600-plus', label: '$600 and up' },
  ]);
  const formFactors = split(models.map(({ slug, specs }) => {
    const design = specs.design?.value ?? null;
    return { slug, value: design?.startsWith('enclosed-') ? 'enclosed' : design };
  }), [
    { key: 'open-top', label: 'Open-top' },
    { key: 'enclosed', label: 'Enclosed' },
    { key: 'rake', label: 'Rake' },
  ]);

  const sensorModels = new Map();
  for (const { slug, specs } of models) {
    for (const type of new Set((specs.safetySensors?.value ?? []).map(sensorType))) {
      if (!sensorModels.has(type)) sensorModels.set(type, []);
      sensorModels.get(type).push(slug);
    }
  }
  const sensors = {
    knownCount: models.filter(model => model.specs.safetySensors !== null).length,
    sampleSize,
    types: [...sensorModels].map(([label, modelSlugs]) => ({ label, modelSlugs, count: modelSlugs.length }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'en-US')),
  };

  const litterCompatibility = split(models.map(({ slug, supplyCompatibility }) => ({ slug, value: supplyCompatibility.litterType })), [
    { key: 'standard-clumping', label: 'Standard clumping litter supported' },
    { key: 'proprietary-tray', label: 'Proprietary crystal trays specified' },
  ]);
  const wasteCompatibility = split(models.map(({ slug, supplyCompatibility }) => ({ slug, value: supplyCompatibility.wasteType })), [
    { key: 'standard-bag', label: 'Any bag that fits' },
    { key: 'proprietary-tray', label: 'Model-specific tray system' },
  ]);
  const supplyTypes = [
    { key: 'liner', label: 'Liners or bags' },
    { key: 'carbon-filter', label: 'Carbon filters or deodorizers' },
    { key: 'odor-supply', label: 'Odor-control refill' },
    { key: 'crystal-tray', label: 'Crystal litter trays' },
  ].map(type => {
    const listed = models.filter(row => row.costs.monthlyItems.some(item => item.kind === type.key));
    const compatibility = listed.filter(({ supplyCompatibility }) => (
      (type.key === 'liner' && supplyCompatibility.wasteType === 'standard-bag')
      || (type.key === 'crystal-tray' && supplyCompatibility.wasteType === 'proprietary-tray')
    ));
    return {
      ...type,
      modelSlugs: listed.map(row => row.slug),
      knownCount: listed.length,
      compatibilityKnownCount: compatibility.length,
      sampleSize,
    };
  });

  const totalCost = tcoByCatCount.map(({ catCount, horizons }) => ({
    catCount,
    horizons: horizons.map(({ years, baselineUsd, models }) => {
      const projections = [...models.values()];
      const coverage = {
        completeCount: projections.filter(row => row.hasCompleteSupplyPricing).length,
        lowerBoundCount: projections.filter(row => row.isLowerBound).length,
      };
      return {
        years,
        baselineUsd,
        automaticUsd: { ...distribution(projections.map(row => row.totalUsd), sampleSize), ...coverage },
        deltaVsBaselineUsd: { ...distribution(projections.map(row => row.deltaVsBaselineUsd), sampleSize), ...coverage },
      };
    }),
  }));

  return {
    sampleSize, asOf, testingDisclosure: TESTING_DISCLOSURE,
    currency: 'USD',
    verifiedDateRange: { min: dates[0] ?? null, max: dates.at(-1) ?? null },
    msrpUsd: { ...distribution(models.map(model => model.msrpUsd), sampleSize), tiers: priceTiers },
    formFactors,
    safety: {
      sensors,
      minAutoCycleLb: distribution(models.map(model => model.specs.catWeight?.value.minAutoCycleLb ?? null), sampleSize),
      minAutoCycleAgeMonths: distribution(models.map(model => model.specs.catWeight?.value.minAutoCycleAgeMonths ?? null), sampleSize),
      maxRecommendedLb: distribution(models.map(model => model.specs.catWeight?.value.maxRecommendedLb ?? null), sampleSize),
      maxRecommendedCats: distribution(models.map(model => model.specs.suitability?.value.maxRecommendedCats ?? null), sampleSize),
      maxRecognizedCats: distribution(models.map(model => model.specs.suitability?.value.maxRecognizedCats ?? null), sampleSize),
    },
    consumables: { litterCompatibility, wasteCompatibility, supplyTypes },
    policies: {
      warrantyMonths: distribution(models.map(model => model.policies.warranty?.value.months ?? null), sampleSize),
      trialDays: distribution(models.map(model => model.policies.trial?.value.days ?? null), sampleSize),
      returnDays: distribution(models.map(model => model.policies.returns?.value.days ?? null), sampleSize),
    },
    tcoAssumptions: { ...costScenario, manualBaseline: DEFAULT_MANUAL_BASELINE },
    totalCost,
    coverageFields: [...coverageFields],
    models,
    chartSeries: {
      msrp: models.map(({ slug, msrpUsd }) => ({ slug, msrpUsd })),
      cumulativeTco: tcoByCatCount.map(({ catCount, horizons }) => ({
        catCount,
        series: [
          { slug: DEFAULT_MANUAL_BASELINE.slug, points: horizons.map(({ years, baselineUsd }) => ({ years, totalUsd: baselineUsd, isLowerBound: false })) },
          ...models.map(({ slug, tco }) => ({
            slug,
            points: (tco.find(row => row.catCount === catCount)?.horizons ?? []).map(({ years, totalUsd, isLowerBound }) =>
              ({ years, totalUsd, isLowerBound })),
          })),
        ],
      })),
    },
  };
}
