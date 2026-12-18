export const AFFILIATE_DISCLOSURE =
  'We may earn a commission if you buy through links on this page, at no extra cost to you.';

export function isCommissionDisclosure(text) {
  return /\b(?:earn|receive|get) (?:\S+\s+){0,4}commissions?\b|\bas an Amazon Associate\b[^.]*\bearn\b/i
    .test(text.replace(/\s+/g, ' '));
}

export function isHiddenDisclosure({ hidden, ariaHidden, classes = [], style = '' }) {
  return (hidden !== undefined && hidden !== false) || ariaHidden === true || ariaHidden === 'true'
    || classes.some(name => ['hidden', 'sr-only', 'visually-hidden'].includes(name))
    || /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.0+)?)(?:\s*!important)?\s*(?:;|$)/i.test(style);
}
