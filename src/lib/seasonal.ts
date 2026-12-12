/**
 * Build-time seasonal copy and merchandising windows.
 *
 * Frontmatter can use `{year}` and `{month}` tokens; they resolve when the site is
 * built (the nightly deploy keeps them current), so "Best Cat Gifts {year}" becomes
 * "Best Cat Gifts 2027" on the first build after January 1.
 *
 * Honesty guard: posts whose offers expire set `seasonalUntil` (e.g. coupon pages
 * with codes valid through Dec 31). After that date the tokens freeze at that date's
 * month/year instead of implying fresh, still-valid deals.
 *
 * Only titles and meta descriptions use tokens. Black Friday posts keep
 * literal years so past offers stay attached to their campaign.
 */
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** The site is published from Germany for a US audience; use US Eastern for "today". */
export function buildDate(now: Date = new Date()): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value) - 1;
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  return { year, month, day };
}

// The 2026 promotion ran from Amazon's November 19 kickoff through Cyber Week on December 1.
// Each campaign needs its own dates so the archive never becomes next year's seasonal link.
const blackFridayStart = new Date('2026-11-19T00:00:00-05:00');
const blackFridayEnd = new Date('2026-12-02T00:00:00-05:00');

export function shoppingNavItem(now: Date = new Date()) {
  if (now >= blackFridayStart && now < blackFridayEnd) {
    return { href: '/blog/black-friday-cat-deals', label: 'Black Friday' };
  }
  return { href: '/guides/litter-box', label: 'Litter Box Guide' };
}

export function showChristmasGuides(now: Date = new Date()) {
  const { month, day } = buildDate(now);
  return month === 11 && day <= 26;
}

export function resolveSeasonal(value: string, until?: Date, now?: Date): string;
export function resolveSeasonal(value: string | undefined, until?: Date, now?: Date): string | undefined;
export function resolveSeasonal(value: string | undefined, until?: Date, now: Date = new Date()) {
  if (!value || !value.includes('{')) return value;
  const effective = until && until.getTime() < now.getTime() ? until : now;
  const { year, month } = buildDate(effective);
  return value.replaceAll('{year}', String(year)).replaceAll('{month}', MONTHS[month]);
}

export const hasSeasonalToken = (value?: string) => Boolean(value && /\{(year|month)\}/.test(value));
