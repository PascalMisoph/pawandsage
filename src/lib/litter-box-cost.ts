import type { compareTcoInputs } from './litter-box-tco.mjs';

export function litterBoxCost(years: number, upfront: number, monthly: number) {
  return upfront + years * 12 * monthly;
}

export const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function formatTcoAmount(value: number | null, isLowerBound = false, signed = false) {
  if (value === null) return 'Unavailable';
  return `${isLowerBound ? '≥ ' : ''}${signed && value > 0 ? '+' : ''}${usd.format(value)}`;
}

export function tcoCoverageLabel(row: ReturnType<typeof compareTcoInputs>[number]) {
  if (row.isBaseline) return 'Manual benchmark';
  if (row.isLowerBound) return 'Lower bound (partial supplies)';
  return row.hasCompleteSupplyPricing ? 'All required supplies included' : 'MSRP unavailable';
}
