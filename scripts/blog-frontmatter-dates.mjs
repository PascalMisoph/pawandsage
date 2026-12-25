export const BLOG_DIRECTORY = 'src/content/blog';

export function isBlogArticle(file) {
  return /\.mdx?$/.test(file);
}

export function blogDate(source, field) {
  const frontmatter = source.match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  const match = frontmatter?.[1].match(new RegExp(`^${field}:[ \\t]*(.*)$`, 'm'));
  if (!match) return undefined;
  const value = match[1].replace(/(?:^|\s+)#.*$/, '').trim();
  return value.replace(/^(['"])(.*)\1$/, '$2');
}
