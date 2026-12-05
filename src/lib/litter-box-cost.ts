export function litterBoxCost(years: number, upfront: number, monthly: number) {
  return upfront + years * 12 * monthly;
}

export const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
