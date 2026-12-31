import assert from 'node:assert/strict';
import test from 'node:test';
import catalogData from '../src/data/products/automatic-litter-boxes.json' with { type: 'json' };
import { createLitterBoxCatalog, listEditorialLitterBoxes, resolveLitterBoxOffers } from '../src/data/products/index.mjs';
import { DEFAULT_TCO_SCENARIO, getTcoInputs, projectTco } from '../src/lib/litter-box-tco.mjs';
import { buildMarketReport, MARKET_REPORT_AS_OF } from '../src/lib/market-report.mjs';
import { merchants } from '../src/lib/merchants.mjs';

const products = listEditorialLitterBoxes();
const report = buildMarketReport(products, DEFAULT_TCO_SCENARIO, MARKET_REPORT_AS_OF);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} should equal ${expected}`);

test('describes the catalog sample and computes exact MSRP coverage, statistics and tier boundaries', () => {
  assert.equal(report.sampleSize, 8);
  assert.equal(report.asOf, MARKET_REPORT_AS_OF);
  assert.equal(report.currency, 'USD');
  assert.deepEqual(report.verifiedDateRange, { min: '2026-12-31', max: '2026-12-31' });
  assert.equal(report.testingDisclosure, 'Spec, pricing, and policy analysis based on verified manufacturer and retailer data.');
  assert.equal(report.msrpUsd.sampleSize, 8);
  assert.equal(report.msrpUsd.knownCount, 8);
  assert.equal(report.msrpUsd.min, 139.99);
  assert.equal(report.msrpUsd.max, 799);
  near(report.msrpUsd.median, (549.99 + 599) / 2);
  near(report.msrpUsd.mean, (139.99 + 199 + 499 + 549.99 + 599 + 599.99 + 699 + 799) / 8);
  assert.deepEqual(report.msrpUsd.tiers.groups.map(group => group.count), [2, 4, 2]);
  assert.deepEqual(report.msrpUsd.tiers.groups[1].modelSlugs, ['litter-robot-evo', 'neakasa-m1-plus', 'petlibro-luma', 'petkit-puramax-2']);
  assert.deepEqual(report.msrpUsd.tiers.unknownModelSlugs, []);
  assert.deepEqual(report.chartSeries.msrp, report.models.map(({ slug, msrpUsd }) => ({ slug, msrpUsd })));
});

test('counts open, enclosed and rake form factors with model identifiers and percentages', () => {
  assert.equal(report.formFactors.knownCount, 8);
  assert.deepEqual(report.formFactors.groups.map(({ count, percentOfKnown }) => [count, percentOfKnown]), [[3, 37.5], [4, 50], [1, 12.5]]);
  assert.deepEqual(report.formFactors.groups[0].modelSlugs, ['neakasa-m1-plus', 'petlibro-luma', 'catlink-scooper-open-x']);
  assert.deepEqual(report.formFactors.groups[1].modelSlugs, ['litter-robot-4', 'litter-robot-evo', 'litter-robot-5', 'petkit-puramax-2']);
  assert.deepEqual(report.formFactors.groups[2].modelSlugs, ['petsafe-scoopfree-crystal-classic']);
});

test('groups stated sensor types and keeps exact coverage for weight, age, and household limits', () => {
  const { sensors, minAutoCycleLb, minAutoCycleAgeMonths, maxRecommendedLb, maxRecommendedCats, maxRecognizedCats } = report.safety;
  assert.deepEqual([sensors.knownCount, sensors.sampleSize], [8, 8]);
  assert.equal(sensors.types.find(type => type.label === 'Weight sensors').count, 7);
  assert.deepEqual(sensors.types.find(type => type.label === 'Infrared sensors').modelSlugs, ['neakasa-m1-plus', 'petlibro-luma', 'catlink-scooper-open-x']);
  assert.deepEqual([minAutoCycleLb.min, minAutoCycleLb.max, minAutoCycleLb.knownCount], [2.2, 3.3, 6]);
  assert.deepEqual([minAutoCycleAgeMonths.min, minAutoCycleAgeMonths.max, minAutoCycleAgeMonths.knownCount], [6, 6, 4]);
  assert.deepEqual([maxRecommendedLb.min, maxRecommendedLb.max, maxRecommendedLb.knownCount], [15, 33, 8]);
  assert.deepEqual([maxRecommendedCats.min, maxRecommendedCats.max, maxRecommendedCats.knownCount], [2, 5, 3]);
  assert.deepEqual([maxRecognizedCats.max, maxRecognizedCats.knownCount], [10, 1]);
});

test('uses documented supply compatibility and preserves the unknown generic replacements', () => {
  const { litterCompatibility, wasteCompatibility, supplyTypes } = report.consumables;
  assert.equal(litterCompatibility.knownCount, 8);
  assert.deepEqual(litterCompatibility.groups.map(group => group.count), [7, 1]);
  assert.equal(wasteCompatibility.knownCount, 2);
  assert.deepEqual(wasteCompatibility.groups.map(group => group.modelSlugs), [['neakasa-m1-plus'], ['petsafe-scoopfree-crystal-classic']]);
  assert.equal(wasteCompatibility.unknownModelSlugs.length, 6);
  assert.deepEqual(supplyTypes.map(type => [type.key, type.knownCount]), [
    ['liner', 7], ['carbon-filter', 4], ['odor-supply', 2], ['crystal-tray', 1],
  ]);
  assert.deepEqual(supplyTypes.map(type => type.compatibilityKnownCount), [1, 0, 0, 1]);
});

test('benchmarks warranties, trial periods and return windows independently', () => {
  const compact = metric => [metric.min, metric.median, metric.max, metric.knownCount, metric.sampleSize];
  assert.deepEqual(compact(report.policies.warrantyMonths), [12, 12, 24, 8, 8]);
  assert.deepEqual(compact(report.policies.trialDays), [90, 90, 90, 4, 8]);
  assert.deepEqual(compact(report.policies.returnDays), [30, 90, 90, 7, 8]);
});

test('computes one-, three-, and five-year ranges and chart values for one and two cats', () => {
  const expected = [
    [[380, 433.95, 1244.2], [1100, 1021.87, 2134.6], [1820, 1609.79, 3025]],
    [[740, 727.91, 1689.4], [2180, 1903.75, 3493.740588235294], [3620, 3079.59, 5422.9076470588225]],
  ];
  for (const [catIndex, { catCount, horizons }] of report.totalCost.entries()) {
    assert.equal(catCount, catIndex + 1);
    assert.deepEqual(horizons.map(row => row.years), [1, 3, 5]);
    const chart = report.chartSeries.cumulativeTco[catIndex];
    assert.equal(chart.catCount, catCount);
    assert.equal(chart.series.length, 9);
    for (const [index, horizon] of horizons.entries()) {
      const { automaticUsd, baselineUsd, deltaVsBaselineUsd, years } = horizon;
      const [baseline, min, max] = expected[catIndex][index];
      assert.equal(baselineUsd, baseline);
      assert.equal(automaticUsd.knownCount, 8);
      assert.equal(automaticUsd.sampleSize, 8);
      assert.equal(automaticUsd.completeCount, 8);
      assert.equal(automaticUsd.lowerBoundCount, 0);
      assert.equal(deltaVsBaselineUsd.completeCount, 8);
      assert.equal(deltaVsBaselineUsd.lowerBoundCount, 0);
      near(automaticUsd.min, min);
      near(automaticUsd.max, max);
      const prices = products.map(product => projectTco(getTcoInputs(product), { catCount }, years).totalUsd)
        .filter(total => total !== null).sort((a, b) => a - b);
      near(automaticUsd.median, (prices[3] + prices[4]) / 2);
      near(deltaVsBaselineUsd.median, automaticUsd.median - baseline);
      assert.deepEqual(chart.series[0].points[index], { years, totalUsd: baseline, isLowerBound: false });
      for (const model of report.models) {
        const point = chart.series.find(series => series.slug === model.slug).points[index];
        const modelProjection = model.tco[catIndex].horizons[index];
        assert.equal(point.totalUsd, modelProjection.totalUsd);
        assert.equal(point.isLowerBound, modelProjection.isLowerBound);
        assert.equal(modelProjection.isLowerBound, false);
        assert.equal(modelProjection.hasCompleteSupplyPricing, true);
        assert.ok(Number.isFinite(point.totalUsd));
      }
    }
  }
  const custom = buildMarketReport(products, { monthlyLitterPerCatUsd: 15, includeExtendedWarranty: true }, '2026-12-21');
  assert.equal(custom.asOf, '2026-12-21');
  assert.equal(custom.totalCost[0].horizons[0].baselineUsd, 200);
  assert.deepEqual(custom.msrpUsd, report.msrpUsd);
  assert.notDeepEqual(custom.totalCost, report.totalCost);
});

test('counts each total as complete only after a positive budget covers its supply gaps', () => {
  const fixtures = structuredClone(catalogData);
  const costs = fixtures[0].facts.costs;
  costs.coverage = 'partial';
  costs.monthlyItems.find(item => item.kind === 'liner').unitsPerMonth = null;
  const sample = createLitterBoxCatalog(fixtures).listEditorialLitterBoxes();
  for (const [budget, completeCount, lowerBoundCount] of [[0, 7, 1], [5, 8, 0]]) {
    const snapshot = buildMarketReport(sample, { monthlyLinersPerCatUsd: budget });
    for (const { horizons } of snapshot.totalCost) {
      for (const { automaticUsd, deltaVsBaselineUsd } of horizons) {
        for (const distribution of [automaticUsd, deltaVsBaselineUsd]) {
          assert.equal(distribution.knownCount, 8);
          assert.equal(distribution.completeCount, completeCount);
          assert.equal(distribution.lowerBoundCount, lowerBoundCount);
        }
      }
    }
  }
});

test('retains exact source URLs, dates and fact keys, with no affiliate or unserializable values', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(report)), report);
  for (const [index, row] of report.models.entries()) {
    const product = products[index];
    assert.deepEqual(row.sources.map(({ title, ...source }) => {
      assert.equal(title, source.key.replaceAll('-', ' '));
      assert.equal(new URL(source.url).protocol, 'https:');
      return source;
    }), product.sources);
    assert.deepEqual(row.specs, product.specs);
    assert.deepEqual(row.policies, product.policies);
    assert.deepEqual(row.costs, product.costs);
    const sourceKeys = new Set(row.sources.map(source => source.key));
    for (const fact of [...Object.values(row.specs), ...Object.values(row.policies), ...row.costs.monthlyItems]) {
      for (const key of fact?.sourceKeys ?? []) assert.ok(sourceKeys.has(key));
    }
    assert.equal(row.lastVerified, product.lastVerified);
    assert.ok(row.knownFieldCount > 0 && row.knownFieldCount <= report.coverageFields.length);
  }
  assert.deepEqual(report.models.map(row => row.knownFieldCount), [11, 11, 11, 8, 11, 9, 8, 8]);
  const snapshot = JSON.stringify(report);
  assert.doesNotMatch(snapshot, /clickref=|tag=pawandsage21-20|"offers"|"merchantKey"|"commissionRate"/);
});

test('excludes missing specs and preserves null summaries for empty samples', () => {
  const [product] = products;
  const partial = { ...product, specs: { ...product.specs, design: null, safetySensors: null, catWeight: null } };
  const sparse = buildMarketReport([partial]);
  assert.equal(sparse.formFactors.knownCount, 0);
  assert.equal(sparse.formFactors.groups[0].percentOfKnown, null);
  assert.equal(sparse.safety.sensors.knownCount, 0);
  assert.equal(sparse.safety.minAutoCycleAgeMonths.min, null);
  const empty = buildMarketReport([]);
  assert.deepEqual(empty.verifiedDateRange, { min: null, max: null });
  assert.equal(empty.msrpUsd.median, null);
  assert.equal(empty.totalCost[0].horizons[0].automaticUsd.max, null);
  assert.equal(empty.totalCost[0].horizons[0].automaticUsd.completeCount, 0);
  assert.equal(empty.totalCost[0].horizons[0].automaticUsd.lowerBoundCount, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(empty)), empty);
});

test('report facts and aggregates stay identical when merchants, offers and commissions change', () => {
  const changed = structuredClone(catalogData);
  changed[0].offers.reverse();
  changed[1].offers = [];
  const registry = structuredClone(merchants);
  Object.assign(registry.amazon, { active: false, commissionRate: 0.01 });
  Object.assign(registry.neakasa, { active: true, commissionRate: 0.75 });
  const catalog = createLitterBoxCatalog(changed, registry);
  const context = { pageSlug: 'automatic-litter-box-market-report-2027', position: 'table-neakasa-m1-plus' };
  assert.notDeepEqual(catalog.resolveLitterBoxOffers('neakasa-m1-plus', context), resolveLitterBoxOffers('neakasa-m1-plus', context));
  assert.deepEqual(buildMarketReport(catalog.listEditorialLitterBoxes()), report);
});
