import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { BLOG_DIRECTORY, blogDate, isBlogArticle } from './blog-frontmatter-dates.mjs';

const { values } = parseArgs({
  options: {
    base: { type: 'string' },
    'allow-bulk-updated-dates': { type: 'boolean' },
  },
});
const override = values['allow-bulk-updated-dates'] || process.env.ALLOW_BULK_UPDATED_DATES === '1';

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function gitFile(spec) {
  try {
    return git('show', spec);
  } catch (error) {
    if (error.status === 128 && /does not exist|not in the index|exists on disk/.test(error.stderr)) return '';
    throw error;
  }
}

function workingFile(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }
}

try {
  process.chdir(git('rev-parse', '--show-toplevel').trim());
} catch (error) {
  if (error.code !== 'ENOENT' && !/not a git repository/.test(error.stderr)) throw error;
  console.log('Skipping updatedDate check: Git or the Git repository is unavailable.');
  process.exit(0);
}

const requestedBase = values.base ?? process.env.BASE_REF;
let base;
try {
  base = requestedBase
    ? git('rev-parse', '--verify', '--end-of-options', `${requestedBase}^{commit}`).trim()
    : git('merge-base', 'origin/main', 'HEAD').trim();
} catch (error) {
  if (error.status !== 1 && error.status !== 128) throw error;
  console.log(`Skipping updatedDate check: no comparison base is available for ${requestedBase || 'origin/main'}.`);
  process.exit(0);
}

try {
  const files = new Set([
    ...git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD', '--', BLOG_DIRECTORY).split('\0'),
    ...git('diff', '--cached', '--name-only', '--no-renames', '-z', 'HEAD', '--', BLOG_DIRECTORY).split('\0'),
    ...git('diff', '--name-only', '--no-renames', '-z', '--', BLOG_DIRECTORY).split('\0'),
    ...git('ls-files', '--others', '--exclude-standard', '-z', '--', BLOG_DIRECTORY).split('\0'),
  ]);

  const affected = [...files].filter(isBlogArticle).sort().filter((file) => {
    const before = blogDate(gitFile(`${base}:${file}`), 'updatedDate');
    return [gitFile(`HEAD:${file}`), gitFile(`:${file}`), workingFile(file)].some((source) => {
      const after = blogDate(source, 'updatedDate');
      return Boolean(after) && after !== before;
    });
  });
  console.log(`updatedDate added or changed in ${affected.length} article(s) versus ${base.slice(0, 12)}.`);
  for (const file of affected) console.log(`  ${file}`);
  if (affected.length > 5) {
    if (override) console.log('Bulk updatedDate override applied.');
    else {
      console.error('More than five articles changed updatedDate. Use --allow-bulk-updated-dates only for an intentional bulk update.');
      process.exitCode = 1;
    }
  }
} catch (error) {
  console.error(`Could not check updatedDate changes: ${error.stderr?.trim() || error.message}`);
  process.exitCode = 1;
}
