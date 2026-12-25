import { z } from 'zod';
import data from '../data/safety.json' with { type: 'json' };

export const safetyPath = '/guides/is-it-safe-for-cats';
export const safetySections = [
  { kind: 'plant', id: 'plants', label: 'Plants' },
  { kind: 'food', id: 'foods', label: 'Foods and drinks' },
  { kind: 'essential-oil', id: 'essential-oils', label: 'Essential oils' },
] as const;

export const verdictLabels = {
  toxic: 'Toxic to cats',
  caution: 'Use caution',
  safe: 'Non-toxic',
};

const publishers = [
  'ASPCA Animal Poison Control Center', 'Pet Poison Helpline', 'Merck Veterinary Manual',
  'VCA Animal Hospitals', 'Cornell Feline Health Center', 'U.S. Food and Drug Administration',
  'Texas A&M School of Veterinary Medicine', 'WSAVA',
] as const;
const slug = z.string().regex(/^[a-z][a-z\d]*(?:-[a-z\d]+)*$/);
const nonempty = z.string().trim().min(1);
const reserved = new Set([
  ...safetySections.flatMap(({ id, kind }) => [id, kind]),
  'holiday-plants', 'related-guides', 'faq', 'sources', 'safety-search',
  'main-content', 'site-nav', 'sticky-cta', 'article-faq-title',
]);
const eggArticle = '/blog/can-cats-eat-scrambled-eggs';
const entry = z.strictObject({
  id: slug.refine((id) => !reserved.has(id) && !id.startsWith('email-capture-')),
  subject: nonempty,
  kind: z.enum(['plant', 'food', 'essential-oil']),
  verdict: z.enum(['safe', 'caution', 'toxic']),
  scientificName: nonempty.nullable(),
  aliases: z.array(nonempty),
  summary: nonempty,
  symptoms: z.array(nonempty),
  immediateAction: z.array(nonempty).min(1),
  sources: z.array(z.strictObject({ name: z.enum(publishers), url: z.url({ protocol: /^https$/ }) })).min(1),
  checkedOn: z.iso.date(),
  sourceSlug: slug,
  article: z.literal(eggArticle).nullable(),
}).refine((row) => row.verdict === 'safe' || row.symptoms.length > 0, 'Warnings require symptoms')
  .refine((row) => row.id === 'scrambled-eggs' ? row.article === eggArticle : row.article === null,
    'Only scrambled eggs link to a full article');

export const safetyEntries = z.array(entry)
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length, 'Duplicate safety IDs')
  .parse(data);
const verdictOrder = { toxic: 0, caution: 1, safe: 2 };
function byKind(kind: typeof safetySections[number]['kind']) {
  return safetyEntries.filter((row) => row.kind === kind).sort((a, b) =>
    verdictOrder[a.verdict] - verdictOrder[b.verdict] || a.subject.localeCompare(b.subject, 'en-US'));
}
export const safetyByKind = {
  plant: byKind('plant'),
  food: byKind('food'),
  'essential-oil': byKind('essential-oil'),
};
export const safetyById = new Map(safetyEntries.map((row) => [row.id, row]));
export const formatSafetyDate = (date: string) => new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
}).format(new Date(date));
