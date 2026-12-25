import clusters from './amazon-clusters.json' with { type: 'json' };
import { AMAZON_TAG } from './affiliate-links.mjs';

const tagByCluster = {
  'Litter-Robot / Automatic Litter Boxes': 'pawandsage-autolitter-20',
  'Cat Litter': 'pawandsage-litter-20',
  Feeders: 'pawandsage-feeders-20',
  'Water Fountains': 'pawandsage-fountains-20',
  'Cat Food / Treats': 'pawandsage-food-20',
  'Toys / Enrichment': 'pawandsage-toys-20',
  'Travel / Outdoor / Carriers': 'pawandsage-travel-20',
  'Gifts / Deals / Tech / New Cat': 'pawandsage-gifts-20',
  'Toxic Plants / Safety': 'pawandsage-care-20',
  'Behavior / Health': 'pawandsage-care-20',
  'Seasonal Care / Comfort (cooling, heating, beds, grooming)': 'pawandsage-care-20',
};

const clusterBySlug = new Map();
for (const [cluster, slugs] of Object.entries(clusters)) {
  if (!Object.hasOwn(tagByCluster, cluster)) throw new Error(`Unknown Amazon topic cluster: ${cluster}`);
  for (const slug of slugs) {
    if (clusterBySlug.has(slug)) throw new Error(`Multiple Amazon topic clusters for ${slug}`);
    clusterBySlug.set(slug, cluster);
  }
}

const automaticLitterBoxPages = new Set([
  '/tools/automatic-litter-box-cost-calculator',
  '/tools/automatic-litter-box-finder',
]);

// The inventory tracks blog slugs. Standalone guides map to a cluster by path.
const pageClusters = { '/guides/is-it-safe-for-cats': 'Toxic Plants / Safety' };

export function getAmazonTagForPath(pathname) {
  const path = pathname.replace(/\/$/, '');
  const slug = /^\/blog\/([^/]+)$/.exec(path)?.[1];
  if (slug) {
    const cluster = clusterBySlug.get(slug);
    if (!cluster) throw new Error(`Missing Amazon topic cluster for ${slug}`);
    return tagByCluster[cluster];
  }
  if (Object.hasOwn(pageClusters, path)) return tagByCluster[pageClusters[path]];
  return automaticLitterBoxPages.has(path) ? tagByCluster['Litter-Robot / Automatic Litter Boxes'] : AMAZON_TAG;
}

export function rewriteAmazonTag(href, tag) {
  if (!/^(?:https?:)?\/\//i.test(href)) return href;
  const url = URL.parse(href, 'https://www.pawandsage.com');
  if (!url || !/(^|\.)amazon\.com$/i.test(url.hostname)) return href;
  const fragmentIndex = href.indexOf('#');
  const beforeHash = fragmentIndex === -1 ? href : href.slice(0, fragmentIndex);
  const fragment = fragmentIndex === -1 ? '' : href.slice(fragmentIndex);
  // Keep the original encoding of unrelated parameters.
  const queryIndex = beforeHash.indexOf('?');
  const destination = queryIndex === -1 ? beforeHash : beforeHash.slice(0, queryIndex);
  const query = queryIndex === -1 ? '' : beforeHash.slice(queryIndex + 1);
  const parameters = query.split('&').filter(parameter =>
    parameter && new URLSearchParams(parameter).keys().next().value?.toLowerCase() !== 'tag');
  parameters.push(`tag=${tag}`);
  return `${destination}?${parameters.join('&')}${fragment}`;
}
