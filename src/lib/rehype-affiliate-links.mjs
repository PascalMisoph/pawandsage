import rehypeRaw from 'rehype-raw';
import { AFFILIATE_DISCLOSURE, isCommissionDisclosure, isHiddenDisclosure } from './affiliate-disclosure.mjs';
import {
  affiliateAnchorProps, affiliateNetworkForUrl, decorateLegacyAffiliate, inspectLegacyAffiliate,
} from './affiliate-links.mjs';

const JSX_ELEMENTS = new Set(['mdxJsxFlowElement', 'mdxJsxTextElement']);
const parseRaw = rehypeRaw({
  passThrough: [...JSX_ELEMENTS, 'mdxFlowExpression', 'mdxTextExpression', 'mdxjsEsm'],
});
const toProperty = attr => attr.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
const eventProperties = new Set([
  'dataUmamiEvent', 'dataUmamiEventArticle', 'dataUmamiEventPosition', 'dataUmamiEventProduct',
  'dataUmamiEventMerchant', 'dataUmamiEventNetwork', 'dataUmamiEventPage', 'dataUmamiEventProductKey',
  'dataUmamiEventOfferKey', 'dataUmamiEventSubid',
]);
const linkProperties = new Set(['href', 'target', 'rel', ...eventProperties]);

const childrenOf = node => node.children ?? [];
const hasRaw = node => node.type === 'raw' || childrenOf(node).some(hasRaw);
const tagOf = node => JSX_ELEMENTS.has(node.type) ? node.name : node.tagName;
const jsxAttr = (name, value) => ({ type: 'mdxJsxAttribute', name, value });

function attributesOf(node) {
  if (!JSX_ELEMENTS.has(node.type)) return node.properties ?? {};
  return Object.fromEntries((node.attributes ?? []).filter(attr => attr.type === 'mdxJsxAttribute').map(attr => {
    const expression = attr.value?.data?.estree?.body?.[0]?.expression;
    return [toProperty(attr.name), expression?.type === 'Literal' ? expression.value : attr.value];
  }));
}

function textOf(node) {
  if (node.type === 'text') return node.value;
  if (tagOf(node) === 'img') return attributesOf(node).alt ?? '';
  return childrenOf(node).map(textOf).join('');
}

function classesOf(attributes) {
  const classes = attributes.className ?? attributes.class;
  return Array.isArray(classes) ? classes : typeof classes === 'string' ? classes.split(/\s+/) : [];
}

function nextPosition(state, kind) {
  state.counts[kind] = (state.counts[kind] ?? 0) + 1;
  return `${kind}-${state.counts[kind]}`;
}

function positionKind(classes, context) {
  if (classes.includes('product-card-cta') || classes.includes('affiliate-card')) return 'productcard';
  if (classes.includes('product-card-title-link')) return 'title';
  if (classes.includes('product-card-image-link')) return 'image';
  if (classes.includes('funnel-pick')) return 'funnel';
  return context;
}

function writeLinkAttributes(node, updates) {
  if (JSX_ELEMENTS.has(node.type)) {
    node.attributes = node.attributes.filter(attr => !attr.name || !linkProperties.has(toProperty(attr.name)));
    node.attributes.push(...Object.entries(updates).map(([name, value]) => jsxAttr(name, value)));
  } else {
    for (const name of Object.keys(node.properties)) {
      if (linkProperties.has(toProperty(name))) delete node.properties[name];
    }
    for (const [name, value] of Object.entries(updates)) node.properties[toProperty(name)] = value;
  }
}

function decorateAnchor(node, state, context, cardName) {
  const props = attributesOf(node);
  if (typeof props.href !== 'string') return;
  const legacy = inspectLegacyAffiliate(props.href);
  if (!legacy) {
    if (affiliateNetworkForUrl(props.href) || props.dataUmamiEvent === 'affiliate-click') state.affiliates.add(node);
    return;
  }

  const kind = positionKind(classesOf(props), context);
  const ariaProduct = typeof props.ariaLabel === 'string' ? props.ariaLabel.match(/^View (.+?) on Amazon$/i)?.[1] : undefined;
  const link = decorateLegacyAffiliate(props.href, {
    pageSlug: state.article,
    pagePath: `/blog/${state.article}`,
    position: nextPosition(state, kind),
    productLabel: props.dataUmamiEventProduct ?? ariaProduct ?? cardName ?? textOf(node),
    productKey: props.dataUmamiEventProductKey,
    offerKey: props.dataUmamiEventOfferKey,
  });
  if (link) {
    writeLinkAttributes(node, affiliateAnchorProps(link, props.rel));
    state.affiliates.add(node);
  } else {
    // Preserve the words and images of a seller-specific link when its program is disabled.
    if (JSX_ELEMENTS.has(node.type)) node.name = 'span';
    else node.tagName = 'span';
    writeLinkAttributes(node, { 'data-affiliate-gap': legacy.merchantKey });
  }
}

function setDefaultProp(node, name, value) {
  node.attributes ??= [];
  if (!node.attributes.some(attr => attr.name === name)) node.attributes.push(jsxAttr(name, value));
}

function visit(node, state, context = 'inline', cardName) {
  const tag = tagOf(node);
  if (tag === 'a') decorateAnchor(node, state, context, cardName);

  if (tag === 'ProductCard' || tag === 'OfferButtons') {
    const position = nextPosition(state, 'productcard');
    setDefaultProp(node, 'position', position);
    setDefaultProp(node, tag === 'ProductCard' ? 'article' : 'pageSlug', state.article);
  }

  if (tag === 'td' || tag === 'th') context = 'table';
  if (/^h[1-6]$/.test(tag)) context = 'heading';
  if (classesOf(attributesOf(node)).includes('product-card')) {
    const name = childrenOf(node).find(child => classesOf(attributesOf(child)).includes('product-card-name'));
    if (name) cardName = textOf(name);
  }
  for (const child of childrenOf(node)) visit(child, state, context, cardName);
}

function firstAffiliateContext(node, state, visible = true) {
  const tag = tagOf(node);
  const attrs = attributesOf(node);
  const articleOffer = tag === 'OfferButtons' && attrs.disclosure != null && attrs.disclosure !== 'local';
  if (state.affiliates.has(node) || tag === 'ProductCard' || tag === 'LitterBoxCostCalculator' || articleOffer) {
    return 'link';
  }
  // Local OfferButtons includes a disclosure if its offers resolve. It cannot
  // serve as the article disclosure for links that follow its plain-text fallback.
  const classes = classesOf(attrs);
  visible = visible && !isHiddenDisclosure({ hidden: attrs.hidden, ariaHidden: attrs.ariaHidden, classes, style: attrs.style });
  for (const child of childrenOf(node)) {
    const first = firstAffiliateContext(child, state, visible);
    if (first) return first;
  }
  // A notice and an affiliate link in the same paragraph still get an earlier notice.
  if (visible && (tag === 'p' || classes.includes('disclosure')) && isCommissionDisclosure(textOf(node))) return 'disclosure';
  return null;
}

function ensureEarlyDisclosure(tree, state) {
  for (const [index, node] of tree.children.entries()) {
    const first = firstAffiliateContext(node, state);
    if (first === 'disclosure') return;
    if (first === 'link') {
      // Insert immediately before the purchase block, after earlier editorial and urgent guidance.
      tree.children.splice(index, 0, {
        type: 'element',
        tagName: 'p',
        properties: { className: ['disclosure'] },
        children: [{ type: 'text', value: AFFILIATE_DISCLOSURE }],
      });
      return;
    }
  }
}

export default function rehypeAffiliateLinks() {
  return (tree, file) => {
    // Astro runs its Markdown raw-HTML pass after user plugins. Parse here so
    // raw anchors, including their attributes and nested images, share the HAST path.
    if (hasRaw(tree)) tree = parseRaw(tree, file);
    const article = file?.path?.match(/([^/\\]+)\.(?:md|mdx|markdown)$/i)?.[1] ?? 'unknown';
    const state = { article, counts: {}, affiliates: new WeakSet() };
    visit(tree, state);
    ensureEarlyDisclosure(tree, state);
    return tree;
  };
}
