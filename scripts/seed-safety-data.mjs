import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { load } from 'js-yaml';

const { values } = parseArgs({ options: { from: { type: 'string' }, 'dry-run': { type: 'boolean' } } });
if (!values.from) throw new Error('Usage: node scripts/seed-safety-data.mjs --from <dir> [--dry-run]');

const entries = [];
const files = readdirSync(values.from).filter((file) => /\.mdx?$/.test(file));
const survivor = 'can-cats-eat-scrambled-eggs.md';
const paths = files.map((file) => join(values.from, file));
if (!files.includes(survivor)) paths.push(join('src/content/blog', survivor));

for (const path of paths) {
  const match = readFileSync(path, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) continue;
  const { safety, updatedDate, pubDate } = load(match[1]);
  if (!safety) continue;
  const { subject, kind, verdict, summary, sourceName, sourceUrl, scientificName } = safety;
  const sourceSlug = path.split('/').pop().replace(/\.mdx?$/, '');
  entries.push({
    subject, kind, verdict, summary, scientificName,
    sources: [{ name: sourceName, url: sourceUrl }],
    checkedOn: new Date(updatedDate ?? pubDate).toISOString().slice(0, 10),
    sourceSlug,
  });
}
const output = JSON.stringify(entries, null, 2) + '\n';
if (values['dry-run']) process.stdout.write(output);
else writeFileSync('src/data/safety.json', output, { flag: 'wx' });
