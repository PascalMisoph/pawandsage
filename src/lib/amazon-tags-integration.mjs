import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import { getAmazonTagForPath, rewriteAmazonTag } from './amazon-tags.mjs';

function rewritePage(html, tag) {
  const edits = [];
  function visit(node) {
    const href = node.attrs?.find(attr => attr.name === 'href')?.value;
    if (href && /amazon\.com/i.test(href)) {
      const updated = rewriteAmazonTag(href, tag);
      if (updated !== href) {
        const { startOffset, endOffset } = node.sourceCodeLocation.attrs.href;
        const escaped = updated.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
        edits.push({ startOffset, endOffset, value: `href="${escaped}"` });
      }
    }

    if (node.tagName === 'script' && node.attrs.some(attr =>
      attr.name === 'type' && attr.value === 'application/ld+json')) {
      const data = node.childNodes[0];
      if (!data || !/amazon\.com/i.test(data.value)) return;
      let changed = false;
      const schema = JSON.parse(data.value, (_, value) => {
        if (typeof value !== 'string') return value;
        const updated = rewriteAmazonTag(value, tag);
        changed ||= updated !== value;
        return updated;
      });
      if (changed) {
        const { startOffset, endOffset } = data.sourceCodeLocation;
        edits.push({ startOffset, endOffset, value: JSON.stringify(schema).replaceAll('<', '\\u003c') });
      }
    }

    for (const child of node.childNodes ?? []) visit(child);
    if (node.content) visit(node.content);
  }

  visit(parse(html, { sourceCodeLocationInfo: true }));
  // Edit only the affected attributes and script bodies, keeping the rest of the output intact.
  for (const { startOffset, endOffset, value } of edits.sort((a, b) => b.startOffset - a.startOffset)) {
    html = html.slice(0, startOffset) + value + html.slice(endOffset);
  }
  return html;
}

export default function amazonTagsIntegration() {
  return {
    name: 'amazon-cluster-tags',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const output = fileURLToPath(dir);
        const entries = await readdir(output, { recursive: true, withFileTypes: true });
        for (const entry of entries) {
          if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
          const file = join(entry.parentPath, entry.name);
          const pathname = '/' + relative(output, file).split(sep).join('/')
            .replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');
          const tag = getAmazonTagForPath(pathname);
          const html = await readFile(file, 'utf8');
          if (!/amazon\.com/i.test(html)) continue;
          const updated = rewritePage(html, tag);
          if (updated !== html) await writeFile(file, updated);
        }
      },
    },
  };
}
