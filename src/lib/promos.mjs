export const TUFT_AND_PAW_PROMO = {
  // The listed date is inclusive. Use the end of the UTC day as our display cutoff.
  expiresAt: '2026-12-31',
  fallback: 'Check Tuft & Paw for current offers, subscription prices, and eligibility.',
  offers: [
    { code: 'PURR20', terms: '20% off cat furniture and accessories' },
    { code: 'TOFULITTER20', terms: 'Extra 20% off a new Really Great Cat Litter subscription' },
    { code: 'YUM20', terms: 'Extra 20% off a new Really Great Cat Food subscription' },
  ],
};

export function getTuftAndPawPromo(now = new Date()) {
  const { expiresAt, offers } = TUFT_AND_PAW_PROMO;
  const lastDay = new Date(`${expiresAt}T00:00:00Z`);
  const cutoff = lastDay.getTime() + 24 * 60 * 60 * 1000;
  if (!(now.getTime() < cutoff)) return null;

  return {
    cutoff,
    lastDay: lastDay.toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' }),
    offers,
  };
}
