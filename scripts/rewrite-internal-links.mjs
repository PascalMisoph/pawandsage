import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { 'dry-run': { type: 'boolean' } } });
const { redirects } = JSON.parse(readFileSync('vercel.json', 'utf8'));
const destinations = new Map(redirects.map(({ source, destination }) => [source, destination]));
const blogLink = /(?<![\w./%-])(?:(?:https?:)?\/\/[^/\s"'<>]+)?(\/blog\/[a-z\d-]+)\/?(\?[^\s"'<>)]*)?(?:#[^\s"'<>)]*)?/gi;
let changed = 0;

for (const entry of readdirSync('src', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.(?:astro|css|html|[cm]?js|jsx|json|mdx?|tsx?|txt|xml|ya?ml)$/.test(entry.name)) continue;
  const file = join(entry.parentPath, entry.name);
  const oldText = readFileSync(file, 'utf8');
  const newText = oldText.replace(blogLink, (link, source, query = '') => {
    const destination = destinations.get(source);
    const origin = link.slice(0, link.indexOf(source));
    if (!destination || (origin && !/^(?:https?:)?\/\/(?:www\.)?pawandsage\.com$/i.test(origin))) return link;
    const [path, anchor] = destination.split('#');
    return origin + path + query.split('#')[0] + (anchor ? '#' + anchor : '');
  });
  if (newText === oldText) continue;
  changed++;
  if (values['dry-run']) {
    const temporary = mkdtempSync(join(tmpdir(), 'pawandsage-links-'));
    try {
      const updated = join(temporary, 'updated');
      writeFileSync(updated, newText);
      const result = spawnSync('diff', ['-u', '--label', 'a/' + file, '--label', 'b/' + file, file, updated], {
        encoding: 'utf8',
      });
      if (result.status !== 1) throw result.error ?? new Error(result.stderr);
      process.stdout.write(result.stdout);
    } finally {
      rmSync(temporary, { recursive: true, force: true });
    }
  } else {
    writeFileSync(file, newText);
  }
}

console.log(`${values['dry-run'] ? 'Would rewrite' : 'Rewrote'} links in ${changed} file(s).`);
