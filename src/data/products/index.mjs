import { resolveOffers } from '../../lib/affiliate-links.mjs';
import { merchants } from '../../lib/merchants.mjs';
import litterBoxData from './automatic-litter-boxes.json' with { type: 'json' };
import { validateLitterBoxCatalog } from './schema.mjs';

/** @template T @typedef {T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T} DeepReadonly */
/** @typedef {DeepReadonly<import('zod').infer<typeof import('./schema.mjs').litterBoxFactsSchema>>} EditorialLitterBox */
/** @typedef {{ pageSlug: string, position: string, pagePath?: string, market?: import('zod').infer<typeof import('../../lib/merchants.mjs').Market> }} OfferContext */

/** @template T @param {T} value @returns {DeepReadonly<T>} */
function deepFreeze(value) {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return /** @type {DeepReadonly<T>} */ (value);
}

/** @param {EditorialLitterBox} facts */
export function litterBoxLabel({ brand, model, variant }) {
  return variant ? `${brand} ${model} (${variant})` : `${brand} ${model}`;
}

/** @param {unknown} data */
export function createLitterBoxCatalog(data, registry = merchants) {
  const products = deepFreeze(validateLitterBoxCatalog(data, registry));
  const editorial = Object.freeze(products.map(({ facts }) => facts));
  const productsBySlug = new Map(products.map(product => [product.facts.slug, product]));

  /** @param {string} slug @returns {EditorialLitterBox | undefined} */
  function getEditorialLitterBox(slug) {
    return productsBySlug.get(slug)?.facts;
  }

  /** @param {string} slug @param {OfferContext} context */
  function resolveLitterBoxOffers(slug, context) {
    const product = productsBySlug.get(slug);
    if (!product) return [];
    return resolveOffers(product.offers, {
      ...context,
      productKey: product.facts.slug,
      productLabel: litterBoxLabel(product.facts),
    }, registry);
  }

  return {
    listEditorialLitterBoxes: () => editorial,
    getEditorialLitterBox,
    resolveLitterBoxOffers,
    getLitterBoxUnavailableLabel: (slug) => productsBySlug.get(slug)?.unavailableLabel,
  };
}

export const { listEditorialLitterBoxes, getEditorialLitterBox, resolveLitterBoxOffers, getLitterBoxUnavailableLabel } = createLitterBoxCatalog(litterBoxData);
