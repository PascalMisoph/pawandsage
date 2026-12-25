import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'parse5';

const affiliate = 'data-umami-event="affiliate-click"';

function article(slug) {
  const html = readFileSync(`dist/blog/${slug}/index.html`, 'utf8');
  return html.slice(html.indexOf('<main'), html.indexOf('</main>'));
}

function textContent(node) {
  return node.value ?? (node.childNodes ?? []).map(textContent).join(' ');
}

test('the heatstroke callout precedes affiliate links and disclosure', () => {
  const html = article('keep-cats-cool-without-ac');
  const firstAffiliate = html.indexOf(affiliate);
  const disclosure = html.indexOf('class="disclosure"');
  assert.ok(firstAffiliate >= 0);
  assert.ok(disclosure >= 0);
  const intro = html.slice(0, Math.min(firstAffiliate, disclosure));
  assert.match(textContent(parse(intro)), /heatstroke warning:.*veterinarian/is);
  assert.match(intro, /href="#heatstroke"/);
});

for (const [slug, id, required] of [
  ['cat-proof-christmas-tree', 'tinsel', /\(888\) 426-4435/],
  ['best-cat-brushes-for-shedding', 'cat-shampoo', /permethrin/i],
  ['best-cat-brushes-for-shedding', 'hairballs', /veterinarian/i],
  ['feliway-vs-comfort-zone', 'calming-treats', /veterinarian/i],
]) {
  test(`${id} starts with safety advice before its affiliate links`, () => {
    const html = article(slug);
    const start = html.indexOf(`id="${id}"`);
    assert.ok(start >= 0);
    const section = html.slice(start).split(/<h2\b/, 1)[0];
    const nextAffiliate = section.indexOf(affiliate);
    const beforeAffiliate = nextAffiliate < 0 ? section : section.slice(0, nextAffiliate);
    assert.match(textContent(parse(beforeAffiliate)), required);
    if (id === 'tinsel') assert.ok(start < html.indexOf(affiliate));
  });
}

test('safety guide puts both emergency numbers before the lede and any affiliate content', () => {
  const html = readFileSync('dist/guides/is-it-safe-for-cats/index.html', 'utf8');
  const box = /<aside[^>]*role="note"[^>]*aria-labelledby="poison-help"[^>]*>[\s\S]*?<\/aside>/.exec(html);
  assert.ok(box);
  assert.match(box[0], /href="tel:\+18884264435"[^>]*>\(888\) 426-4435/);
  assert.match(box[0], /href="tel:\+18557647661"[^>]*>\(855\) 764-7661/);
  for (const marker of ['Look up a plant', affiliate, 'class="disclosure"']) {
    const position = html.indexOf(marker, html.indexOf('<main'));
    assert.ok(position === -1 || position >= box.index + box[0].length, marker);
  }
});
