import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { BLOG_DIRECTORY, blogDate, isBlogArticle } from '../scripts/blog-frontmatter-dates.mjs';

// These exact pre-policy timestamps are preserved to keep historical metadata intact.
const legacyDates = JSON.parse(readFileSync(new URL('./fixtures/legacy-updated-dates.json', import.meta.url), 'utf8'));

function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function isTimestamp(value) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value ?? '')
    && isCalendarDate(value.slice(0, 10))
    && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString() === value.replace('Z', '.000Z');
}

test('blog publication and update dates are valid calendar dates in order', () => {
  const root = new URL('../', import.meta.url);
  const directory = new URL(`../${BLOG_DIRECTORY}/`, import.meta.url);
  const today = new Date();
  const localToday = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-');
  const files = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && isBlogArticle(entry.name));
  assert.ok(files.length > 0, 'No blog articles found');

  for (const entry of files) {
    const file = join(entry.parentPath, entry.name);
    const source = readFileSync(file, 'utf8');
    const published = blogDate(source, 'pubDate');
    const updated = blogDate(source, 'updatedDate');
    assert.ok(isCalendarDate(published) || isTimestamp(published), `${entry.name} needs a valid pubDate`);
    if (updated === undefined) continue;
    const legacy = legacyDates[relative(fileURLToPath(root), file).replaceAll('\\', '/')];
    assert.ok(isCalendarDate(updated) || (updated === legacy && isTimestamp(updated)), `${entry.name} needs a valid updatedDate (YYYY-MM-DD)`);
    assert.ok(updated.slice(0, 10) <= localToday, `${entry.name} has a future updatedDate (${updated})`);
    assert.ok(updated.slice(0, 10) >= published.slice(0, 10) &&
      (updated.length === 10 || published.length === 10 || updated >= published), `${entry.name} has an updatedDate before pubDate`);
  }
});
