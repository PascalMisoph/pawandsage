import assert from 'node:assert/strict';
import test from 'node:test';
import catalogData from '../src/data/products/automatic-litter-boxes.json' with { type: 'json' };
import { createLitterBoxCatalog, getEditorialLitterBox, listEditorialLitterBoxes, resolveLitterBoxOffers } from '../src/data/products/index.mjs';
import { compareModelsTco, DEFAULT_MANUAL_BASELINE, DEFAULT_TCO_SCENARIO, getTcoInputs, projectTco } from '../src/lib/litter-box-tco.mjs';
import { merchants } from '../src/lib/merchants.mjs';

const products = listEditorialLitterBoxes();
const lr4 = getEditorialLitterBox('litter-robot-4');
const lr4Inputs = getTcoInputs(lr4);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} should equal ${expected}`);

test('extracts catalog MSRP, dates, warranty, and consumable price and usage evidence', () => {
  const { costs, policies, lastVerified } = lr4;
  assert.equal(lr4Inputs.hardwareUsd, costs.msrp.cents / 100);
  assert.equal(lr4Inputs.hardwareSourceKey, costs.msrp.sourceKey);
  assert.equal(lr4Inputs.hardwareVerifiedOn, costs.msrp.priceVerifiedOn);
  assert.equal(lr4Inputs.lastVerified, lastVerified);
  assert.equal(lr4Inputs.warrantyMonths, policies.warranty.value.months);
  assert.deepEqual(lr4Inputs.warrantySourceKeys, policies.warranty.sourceKeys);
  assert.equal(lr4Inputs.extendedWarranty.usd, costs.extendedWarranty.price.cents / 100);
  assert.equal(lr4Inputs.extendedWarranty.sourceKey, costs.extendedWarranty.price.sourceKey);
  assert.equal(lr4Inputs.verifiedHardware, true);
  assert.equal(lr4Inputs.verifiedConsumables, true);
  assert.equal(lr4Inputs.upfrontConsumablesUsd, 0);
  assert.deepEqual(lr4Inputs.monthlyItems.map(({ sourceKeys }) => sourceKeys), costs.monthlyItems.map(({ sourceKeys }) => sourceKeys));
  lr4Inputs.monthlyItems.forEach((item, index) => {
    const fact = costs.monthlyItems[index];
    near(item.monthlyUsd, fact.packPrice.cents / 100 / fact.unitsPerPack * fact.unitsPerMonth);
    assert.equal(item.priceSourceKey, fact.packPrice.sourceKey);
  });
  const evo = getTcoInputs(getEditorialLitterBox('litter-robot-evo'));
  assert.equal(evo.verifiedConsumables, false);
  assert.equal(evo.monthlyItems.find(item => item.kind === 'liner').monthlyUsd, null);
});

test('projects one through five years from upfront and unrounded recurring costs', () => {
  for (const years of [1, 2, 3, 4, 5]) {
    const projection = projectTco(lr4Inputs, {}, years);
    assert.equal(projection.years, years);
    assert.equal(projection.catCount, 1);
    assert.equal(projection.hardwareUsd, 699);
    assert.equal(projection.monthlyLitterUsd, 30);
    assert.equal(projection.monthlyConsumablesUsd, 7.8);
    assert.equal(projection.monthlyTotalUsd, 37.8);
    near(projection.recurringTotalUsd, 37.8 * 12 * years);
    near(projection.totalUsd, 699 + 37.8 * 12 * years);
    near(projection.monthlyEffectiveUsd, projection.totalUsd / (12 * years));
    assert.equal(projection.extendedWarrantyUsd, 0);
    assert.equal(projection.usesEstimatedConsumables, false);
    assert.equal(projection.isLowerBound, false);
    assert.equal(projection.hasCompleteSupplyPricing, true);
  }
});

test('scales litter and consumables from the catalog cat count while charging hardware and warranty once', () => {
  const projection = projectTco(lr4Inputs, { catCount: 4, includeExtendedWarranty: true }, 3);
  assert.equal(projection.hardwareUsd, 699);
  assert.equal(projection.extendedWarrantyUsd, 129);
  assert.equal(projection.monthlyLitterUsd, 120);
  assert.equal(projection.monthlyConsumablesUsd, 31.2);
  assert.equal(projection.assumptions.usageScale, 4);
  near(projection.totalUsd, 699 + 129 + 151.2 * 36);
  assert.equal(projection.usesEstimatedConsumables, true);

  const twoCatFacts = { ...lr4Inputs, scenarioCats: 2 };
  const perCatScaled = projectTco(twoCatFacts, { catCount: 4 }, 1);
  near(perCatScaled.monthlyTotalUsd, 37.8 * 2);
  const noPlan = getTcoInputs(getEditorialLitterBox('neakasa-m1-plus'));
  assert.equal(projectTco(noPlan, { includeExtendedWarranty: true }).extendedWarrantyUsd, 0);
});

test('applies custom per-cat supply budgets, including zero, and leaves bundled crystal trays intact', () => {
  const overrides = { monthlyLitterPerCatUsd: 12.5, monthlyLinersPerCatUsd: 4.25, catCount: 3 };
  const projection = projectTco(lr4Inputs, overrides, 1);
  assert.equal(projection.assumptions.litterBasis, 'user-override');
  assert.equal(projection.assumptions.linerBasis, 'user-override');
  assert.equal(projection.monthlyLitterUsd, 37.5);
  assert.equal(projection.monthlyConsumablesUsd, 12.75);
  assert.equal(projection.totalUsd, 699 + 50.25 * 12);
  const zero = projectTco(lr4Inputs, { monthlyLitterPerCatUsd: 0, monthlyLinersPerCatUsd: 0 });
  assert.equal(zero.totalUsd, 699);

  const scoopFree = getTcoInputs(getEditorialLitterBox('petsafe-scoopfree-crystal-classic'));
  const trays = projectTco(scoopFree, overrides, 3);
  const [tray] = scoopFree.monthlyItems;
  assert.equal(trays.monthlyLitterUsd, 0);
  assert.equal(trays.assumptions.litterBasis, 'included-in-tray');
  near(trays.monthlyConsumablesUsd, tray.packUsd / tray.unitsPerPack * 3);
  assert.equal(trays.verifiedHardware, false);
  assert.equal(trays.hardwareUsd, null);
  assert.equal(trays.totalUsd, null);
  assert.equal(trays.monthlyEffectiveUsd, null);
  assert.equal(trays.isLowerBound, false);
  assert.equal(trays.hasCompleteSupplyPricing, false);
});

test('reports partial supply coverage and lets a custom budget replace the omission', () => {
  const luma = getTcoInputs(getEditorialLitterBox('petlibro-luma'));
  const missingKeys = [luma.monthlyItems.find(item => item.kind === 'carbon-filter').key];
  const estimate = projectTco(luma, {}, 1);
  assert.equal(estimate.monthlyLitterUsd, DEFAULT_MANUAL_BASELINE.monthlyLitterPerCatUsd);
  assert.deepEqual(estimate.assumptions.missingMonthlyItemKeys, missingKeys);
  near(estimate.monthlyConsumablesUsd, luma.monthlyItems.find(item => item.kind === 'liner').monthlyUsd);
  assert.equal(estimate.usesEstimatedConsumables, true);
  assert.equal(estimate.isLowerBound, true);
  assert.equal(estimate.hasCompleteSupplyPricing, false);

  const zero = projectTco(luma, { monthlyLinersPerCatUsd: 0, monthlyLitterPerCatUsd: 10 }, 1);
  assert.equal(zero.monthlyConsumablesUsd, 0);
  assert.deepEqual(zero.assumptions.missingMonthlyItemKeys, missingKeys);
  assert.equal(zero.isLowerBound, true);
  assert.equal(zero.hasCompleteSupplyPricing, false);

  const override = projectTco(luma, { monthlyLinersPerCatUsd: 5 }, 1);
  assert.equal(override.monthlyConsumablesUsd, 5);
  assert.deepEqual(override.assumptions.missingMonthlyItemKeys, []);
  assert.equal(override.isLowerBound, false);
  assert.equal(override.hasCompleteSupplyPricing, true);
});

test('requires a positive litter budget to cover missing pricing for listed loose litter', () => {
  const inputs = {
    ...lr4Inputs,
    monthlyItems: lr4Inputs.monthlyItems.map(item => item.kind === 'litter'
      ? { ...item, unitsPerMonth: null, monthlyUsd: null } : item),
  };
  const estimate = projectTco(inputs);
  assert.equal(estimate.monthlyLitterUsd, DEFAULT_MANUAL_BASELINE.monthlyLitterPerCatUsd);
  assert.equal(estimate.isLowerBound, true);
  assert.equal(estimate.hasCompleteSupplyPricing, false);
  assert.deepEqual(estimate.assumptions.missingMonthlyItemKeys, ['lit-clumping-clay']);

  const zero = projectTco(inputs, { monthlyLitterPerCatUsd: 0 });
  assert.equal(zero.isLowerBound, true);
  assert.equal(zero.hasCompleteSupplyPricing, false);

  const override = projectTco(inputs, { monthlyLitterPerCatUsd: 20 });
  assert.equal(override.isLowerBound, false);
  assert.equal(override.hasCompleteSupplyPricing, true);
  assert.deepEqual(override.assumptions.missingMonthlyItemKeys, []);
});

test('marks gaps in listed refills only as lower bounds when a verified MSRP total exists', () => {
  const puramax = getTcoInputs(getEditorialLitterBox('petkit-puramax-2'));
  const scenario = { monthlyLinersPerCatUsd: 5 };
  const missingHardware = projectTco(puramax, scenario);
  assert.deepEqual(missingHardware.assumptions.missingMonthlyItemKeys, ['n50-odor-eliminator']);
  assert.equal(missingHardware.isLowerBound, false);
  assert.equal(missingHardware.hasCompleteSupplyPricing, false);

  const withHardware = projectTco({ ...lr4Inputs, monthlyItems: [...lr4Inputs.monthlyItems, ...puramax.monthlyItems] }, scenario);
  assert.deepEqual(withHardware.assumptions.missingMonthlyItemKeys, ['n50-odor-eliminator']);
  assert.equal(withHardware.isLowerBound, true);
  assert.equal(withHardware.hasCompleteSupplyPricing, false);
});

test('validates the horizon, cat count, and budget inputs', () => {
  for (const years of [0, -1, 6, 1.5, Infinity, NaN, '3']) {
    assert.throws(() => projectTco(lr4Inputs, {}, years), /Years must be an integer/);
  }
  assert.throws(() => projectTco(lr4Inputs, { catCount: 0 }), /Cat count/);
  assert.throws(() => projectTco(lr4Inputs, { monthlyLitterPerCatUsd: -2 }), /Monthly litter/);
  assert.throws(() => projectTco(lr4Inputs, { monthlyLinersPerCatUsd: Infinity }), /Monthly liners/);
});

test('compares every product with an editable manual benchmark and groups models by cost coverage', () => {
  const rows = compareModelsTco(products);
  assert.equal(rows.length, products.length + 1);
  const manual = rows.find(row => row.isBaseline);
  assert.equal(manual.totalUsd, 1100);
  assert.equal(manual.deltaVsBaselineUsd, 0);
  assert.equal(manual.verifiedHardware, false);
  assert.equal(manual.isLowerBound, false);
  assert.equal(manual.hasCompleteSupplyPricing, true);
  assert.match(DEFAULT_MANUAL_BASELINE.assumptionDate, /^\d{4}-\d{2}-\d{2}$/);
  const edited = compareModelsTco(products, { catCount: 2, monthlyLitterPerCatUsd: 10, years: 1 }, {
    ...DEFAULT_MANUAL_BASELINE, hardwareUsd: 25, monthlyLinersPerCatUsd: 3,
  }).find(row => row.isBaseline);
  assert.equal(edited.totalUsd, 25 + (10 + 3) * 2 * 12);
  const known = rows.filter(row => row.totalUsd !== null);
  for (const row of known) near(row.deltaVsBaselineUsd, row.totalUsd - manual.totalUsd);
  assert.deepEqual(known.slice(0, 2).map(row => row.slug), [manual.slug, lr4.slug]);
  assert.ok(known.slice(0, 2).every(row => row.hasCompleteSupplyPricing && !row.isLowerBound));
  const lowerBounds = known.slice(2);
  assert.equal(lowerBounds.length, 5);
  assert.ok(lowerBounds.every(row => row.isLowerBound && !row.hasCompleteSupplyPricing));
  const lowerBoundTotals = lowerBounds.map(row => row.totalUsd);
  assert.deepEqual(lowerBoundTotals, [...lowerBoundTotals].sort((a, b) => a - b));
  assert.deepEqual(rows.slice(-2).map(row => [row.slug, row.deltaVsBaselineUsd, row.isLowerBound, row.hasCompleteSupplyPricing]), [
    ['petkit-puramax-2', null, false, false], ['petsafe-scoopfree-crystal-classic', null, false, false],
  ]);
  const ties = [{ ...lr4, slug: 'fixture-z' }, { ...lr4, slug: 'fixture-a' }];
  assert.deepEqual(compareModelsTco(ties).slice(1).map(row => row.slug), ['fixture-a', 'fixture-z']);
  assert.deepEqual(compareModelsTco([...products].reverse(), DEFAULT_TCO_SCENARIO), rows);
});

test('offer changes, merchant eligibility and commission assumptions leave all TCO outputs identical', () => {
  const changed = structuredClone(catalogData);
  for (const product of changed) product.offers.reverse();
  changed[0].offers = [];
  const registry = structuredClone(merchants);
  Object.assign(registry.amazon, { active: false, commissionRate: 0.99 });
  Object.assign(registry.neakasa, { active: true, commissionRate: 0.01 });
  const catalog = createLitterBoxCatalog(changed, registry);
  const context = { pageSlug: 'automatic-litter-box-cost-calculator', position: 'table-neakasa-m1-plus' };
  assert.notDeepEqual(catalog.resolveLitterBoxOffers('neakasa-m1-plus', context), resolveLitterBoxOffers('neakasa-m1-plus', context));
  const scenario = { catCount: 3, years: 5, monthlyLitterPerCatUsd: 19, includeExtendedWarranty: true };
  assert.deepEqual(compareModelsTco(catalog.listEditorialLitterBoxes(), scenario), compareModelsTco(products, scenario));
});
