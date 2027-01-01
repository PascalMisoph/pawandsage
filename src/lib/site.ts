export const SITE_URL = 'https://www.pawandsage.com';
export const SITE_NAME = 'Paw & Sage';
export const SITE_TAGLINE_LINES = ['Less guessing.', 'Better decisions for your cat.'] as const;
export const SITE_TAGLINE = SITE_TAGLINE_LINES.join(' ');
export const SITE_DESCRIPTION =
  'Data-driven cat product decisions, grounded in feline behavior: buying guides, comparisons, and care guides on behavior, enrichment, and new cats.';
export const SITE_LANGUAGE = 'en-US';
export const SITE_LOGO = '/icon-512.png';

export const ORGANIZATION_ID = `${SITE_URL}#organization`;
export const WEBSITE_ID = `${SITE_URL}#website`;

export const ORGANIZATION = {
  id: ORGANIZATION_ID,
  name: SITE_NAME,
  alternateName: ['Paw and Sage', 'pawandsage.com'] as const,
  legalName: 'Paw & Sage',
  url: SITE_URL,
  email: 'hello@pawandsage.com',
  logo: `${SITE_URL}${SITE_LOGO}`,
  sameAs: ['https://pinterest.com/pawandsage'],
  publishingPrinciples: `${SITE_URL}/editorial-policy`,
};

/**
 * Reference to the one canonical Organization entity (full node emitted site-wide by
 * BaseLayout.astro). Use this for every nested publisher / worksFor / mainEntity.
 */
export const ORGANIZATION_REFERENCE = {
  '@id': ORGANIZATION_ID,
} as const;

export const PERSON = {
  name: 'Pascal Paternoga',
  alternateName: 'Pascal Misoph',
  givenName: 'Pascal',
  familyName: 'Paternoga',
  url: `${SITE_URL}/author/pascal-misoph`,
  id: `${SITE_URL}/author/pascal-misoph#person`,
  jobTitle: 'Founder, writer, and editor',
  sameAs: ['https://www.linkedin.com/in/pascal-misoph'],
  description:
    'Independent publisher of Paw & Sage, focused on data-driven cat product decisions, grounded in feline behavior, with practical guides to enrichment and new cat care.',
};

export const DEFAULT_SOCIAL_IMAGE = '/home-header-premium-wide.png';
