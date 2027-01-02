import { z } from 'zod';
import type { LibraryState, Work } from './model.ts';

export const bookFormats = ['Print', 'Ebook', 'Audiobook'] as const;
export type BookFormat = typeof bookFormats[number];
export const bookFormat = z.enum(bookFormats);
export const isbnSchema = z.string().max(40).transform(text => text.replace(/[\s-]/g,'').toUpperCase()).refine(id => {
  if (/^\d{9}[\dX]$/.test(id)) {
    return [...id].reduce((sum,c,i) => sum + (c === 'X' ? 10 : Number(c)) * (10-i),0) % 11 === 0;
  }
  return /^97[89]\d{10}$/.test(id) && [...id].reduce((sum,c,i) => sum + Number(c) * (i%2 ? 3 : 1),0) % 10 === 0;
}, 'Check the ISBN digits, including the final check digit.');
const label = z.string().trim().min(1).max(200);
export const bookSchema = z.object({
  authors: z.array(label).max(40), publisher:label.optional(), edition:label.optional(), isbn:isbnSchema.optional(),
  pages:z.number().int().min(1).max(1000000).optional(),
  seconds:z.number().int().min(1).max(100000000).optional(),
  openLibrary:z.object({ work:z.string().regex(/^OL\d{1,14}W$/), edition:z.string().regex(/^OL\d{1,14}M$/) }).strict().optional(),
}).strict();
export type Book = z.infer<typeof bookSchema>;
export const readingSchema = z.object({
  position:z.object({unit:z.enum(['pages','percent','seconds']),value:z.number().nonnegative().max(100000000)}).strict().nullable(),
  quotes:z.array(z.object({text:z.string().trim().min(1).max(2000),reference:z.string().trim().max(100)}).strict()).max(100),
}).strict();
export type Reading = z.infer<typeof readingSchema>;
export function measure(work: Work) {
  if (work.format === 'Audiobook') return {unit:'seconds', total:work.book?.seconds} as const;
  if (work.format === 'Ebook') return {unit:'percent', total:100} as const;
  return {unit:'pages', total:work.book?.pages} as const;
}
export function validReading(work: Work, reading: Reading) {
  if (!work.book) return false;
  if (!reading.position) return true;
  const {unit,value} = reading.position;
  const expected = measure(work);
  return unit === expected.unit && (unit === 'percent' || Number.isInteger(value))
    && (expected.total == null || value <= expected.total);
}
export function positionText(work: Work, reading?: Reading) {
  if (!reading?.position) return '';
  const {unit,value} = reading.position;
  const {total} = measure(work);
  if (unit === 'percent') return value + '%';
  const time = (seconds:number) => [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
    .map(n => String(n).padStart(2,'0')).join(':');
  const display = (n:number) => unit === 'seconds' ? time(n) : n;
  return (unit === 'pages' ? 'Page ' : '') + display(value) + (total ? ' of ' + display(total) : '');
}
export function editionText(work: Work) {
  const book = work.book;
  return book ? [book.authors.join(', '),work.format,book.edition,book.publisher].filter(Boolean).join(' · ') : '';
}
export function readingStats(state: LibraryState, year:number) {
  const ids = new Set(state.works.filter(w => w.type === 'books').map(w => w.id));
  const reads = state.events.filter(e => !e.deletedAt && e.kind === 'completion' &&
    ids.has(e.workId) && e.date?.startsWith(year+'-'));
  return {reads:reads.length, editions:new Set(reads.map(e => e.workId)).size};
}
