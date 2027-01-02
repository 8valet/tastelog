import { insertListens, listenBatch, listenSource, sourceKey } from './listening-import.ts';
import { reviewRows, transferCommand } from './transfer.ts';
import {publicCounts} from './memories.ts';
import { musicSchema, ownedFormats } from './music.ts';
import { types, statuses } from './media.ts';
import { bookFormat, bookSchema, readingSchema, validReading } from './books.ts';
import { currentProfile, eligibleTitles } from './shelves.ts';
import { preferenceSchema, presentationCommands, profileFields, publishedSchema } from './preferences.ts';
import { z } from 'zod';
import { matchesTitle } from './text.ts';
import { publicWork, publicRecord, publicEvent, publicList } from './public-fields.ts';
import { rankOverviewPicks } from './discovery.ts';
// Use the interpreter rather than probing new Function under the browser CSP.
z.config({ jitless: true });
export class LibraryCommandError extends Error {}

export { types, statuses, typeNames } from './media.ts';
export const workFormats = ['Manga', 'Manhwa', 'Comics'] as const;

const id = z.string().min(1).max(180).regex(/^[a-zA-Z0-9:_-]+$/);
const stamp = z.string().datetime();
const score = z.number().min(.5).max(5).multipleOf(.5).nullable();
const image = z.string().max(1500).refine(v => !v || /^\/links\//.test(v) || /^\/library\//.test(v) || /^https:\/\//.test(v), 'Use an HTTPS image URL.');
export const workSchema = z.object({
  music:musicSchema.optional(),
  book:bookSchema.optional(),
  id, type: z.enum(types), title: z.string().trim().min(1).max(500), format: z.string().trim().min(1).max(80).optional(), year: z.number().int().min(1800).max(2200).nullable(),
  poster: image, genres: z.array(z.string().trim().min(1).max(80)).max(30),
  episodes: z.number().int().min(0).max(100000).nullable(), seasons: z.number().int().min(0).max(10000).nullable(),
  summary: z.string().max(10000), provider: z.enum(['manual', 'tmdb', 'mal', 'igdb']), providerId: z.string().max(100),
  sourceUrl: z.string().max(1500).refine(v => !v || /^https:\/\//.test(v)),
  aliases: z.array(z.string().trim().min(1).max(500)).max(100).optional(),
}).strict().superRefine((w,ctx) => {
  if (w.type === 'music' ? (!w.music || w.format || w.provider !== 'manual' || w.providerId) : w.music !== undefined)
    ctx.addIssue({code:'custom',message:'Music needs separate credits and a local identity.'});
  if (w.type !== 'books' ? w.book !== undefined :
    !w.book || !bookFormat.safeParse(w.format).success ||
    (w.format === 'Audiobook' ? w.book.pages !== undefined : w.book.seconds !== undefined)) {
    ctx.addIssue({code:'custom',message:'Check the edition format and its page count or duration.'});
  }
});
export const recordSchema = z.object({
  releaseDate:z.iso.date().nullable().optional(),
  liked:z.boolean().optional(),
  illustration:z.number().int().min(0).max(7).nullable().optional(),
  duration:z.number().int().min(1).max(100000).nullable().optional(),
  tags:z.array(z.string().trim().min(1).max(48)).max(20).optional(),
  edition:z.string().trim().max(120).optional(),
  chapter:z.number().int().min(0).max(1000000).optional(),
  albumId:id.optional(),
  ownedFormats:ownedFormats.optional(),
  reading:readingSchema.optional(),
  workId: id, status: z.enum(statuses), rating: score, visibility: z.enum(['private', 'public']),
  favorite: z.number().int().min(1).max(10000).nullable(), notes: z.string().max(20000),
  episodes: z.number().int().min(0).max(100000), season: z.number().int().min(1).max(10000),
  platform: z.string().max(100), hours: z.number().min(0).max(100000).nullable(),
  addedAt: stamp, updatedAt: stamp, deletedAt: stamp.nullable(),
}).strict();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => Number.isFinite(new Date(v).getTime()) && new Date(v).toISOString().slice(0, 10) === v, 'Choose a valid date.').nullable();
export const eventSchema = z.object({
  id, workId: id, date, rating: score, review: z.string().max(20000), spoiler: z.boolean(),
  visibility: z.enum(['private', 'public']), kind: z.enum(['watch', 'completion', 'episodes', 'listen','season','session']),
  pagesRead:z.number().int().positive().max(1000000).optional(),
  chaptersRead:z.number().int().positive().max(1000000).optional(),
  minutes:z.number().int().min(1).max(1440).optional(),
  playthrough:z.number().int().min(1).max(10000).optional(),
  episodeFrom: z.number().int().min(1).max(100000).nullable(), episodeTo: z.number().int().min(1).max(100000).nullable(),
  season: z.number().int().min(1).max(10000), createdAt: stamp, updatedAt: stamp, deletedAt: stamp.nullable(),
  // Internal event provenance. Editing a review must not change overview ranking.
  listenSource:listenSource.optional(),
  diaryOnly: z.literal(true).optional(),
  source: z.object({ provider: z.literal('trakt'), account: z.string().regex(/^[a-f0-9]{64}$/), eventId: z.string().regex(/^\d{1,20}$/), watchedAt: stamp }).strict().optional(),
}).strict();
export const listSchema = z.object({
  ranked:z.boolean().optional(),
  captions:z.array(z.object({workId:id,text:z.string().trim().min(1).max(280)}).strict()).max(500).optional(),
  id, name: z.string().trim().min(1).max(150), description: z.string().max(5000),
  visibility: z.enum(['private', 'public']), workIds: z.array(id).max(5000), updatedAt: stamp, deletedAt: stamp.nullable(),
}).strict();
const overviewSchema = z.record(z.enum(types), z.object({
  label: z.enum(['Favorites', 'Recently watched / finished']),
  workIds: z.array(id).max(5),
}).strict());
export const stateSchema = z.object({
  preferences: preferenceSchema.optional(),
  publishedProfile: publishedSchema.optional(),
  // Older snapshots and backups may predate a category. Empty picks never opt titles in.
  overview: z.preprocess(value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const defaults = Object.fromEntries(types.map(type => [type, { label: 'Recently watched / finished', workIds: [] }]));
    return { ...defaults, ...value };
  }, overviewSchema).optional(),
  works: z.array(workSchema).max(5000), records: z.array(recordSchema).max(5000),
  events: z.array(eventSchema).max(20000), lists: z.array(listSchema).max(1000), applied: z.array(id).max(100),
}).strict().superRefine((s, ctx) => {
  const unique = (values: string[], label: string) => {
    if (new Set(values).size !== values.length) ctx.addIssue({ code: 'custom', message: `Duplicate ${label}.` });
  };
  unique(s.works.map(w => w.id), 'titles'); unique(s.records.map(r => r.workId), 'records');
  unique(s.events.flatMap(e=>e.listenSource ? [sourceKey(e.listenSource.source,e.listenSource.id)] : []),'imported listens');
  unique(s.events.map(e => e.id), 'events'); unique(s.lists.map(l => l.id), 'lists');
  for(const list of s.lists) if(list.captions){
    const members=new Set(list.workIds);
    unique(list.captions.map(c=>c.workId),'captions');
    if(list.captions.some(c=>!members.has(c.workId)))ctx.addIssue({code:'custom',message:'Caption needs a list member.'});
  }
  const works = new Set(s.works.map(w => w.id));
  const byId = new Map(s.works.map(w => [w.id,w]));
  for (const record of s.records) {
    const work = byId.get(record.workId);
    if (record.chapter !== undefined && work?.type!=='books' && work?.type!=='comics')
      ctx.addIssue({code:'custom',message:'Chapters belong to books and comics.'});
    if (record.ownedFormats && work?.music?.kind !== 'album') ctx.addIssue({code:'custom',message:'Formats belong to music only.'});
    if (record.albumId && (work?.music?.kind !== 'track' || byId.get(record.albumId)?.music?.kind !== 'album'))
      ctx.addIssue({code:'custom',message:'A linked track needs a saved album.'});
    if (work?.music?.kind==='artist' && record.status!=='backlog')
      ctx.addIssue({code:'custom',message:'Keep artists as saved items and log plays on an album or track.'});
    if (record.reading && (!work || !validReading(work,record.reading))) {
      ctx.addIssue({code:'custom',message:'Reading progress does not match this edition.'});
    }
  }
  for (const event of s.events) {
    const title = byId.get(event.workId);
    if((event.pagesRead||event.chaptersRead)&&!['books','comics'].includes(title?.type??''))ctx.addIssue({code:'custom',message:'Use pages or chapters on reading entries.'});
    const music = title?.music;
    if ((event.kind==='session' || event.playthrough!==undefined) && title?.type!=='games' ||
        event.minutes!==undefined && event.kind!=='session' ||
        event.kind==='season' && title?.type!=='tv' && title?.type!=='anime')
      ctx.addIssue({code:'custom',message:'Check the progress type for this title.'});
    if (event.listenSource && (!music || event.source || !event.diaryOnly)) ctx.addIssue({code:'custom',message:'Invalid listening source.'});
    if (!!music !== (event.kind === 'listen') || music?.kind === 'artist')
      ctx.addIssue({code:'custom',message:'Log a listen for a music release.'});
    if (byId.get(event.workId)?.book && (event.kind !== 'completion' || !event.date)) {
      ctx.addIssue({code:'custom',message:'Choose a date for each read. Use Read status for an unknown date.'});
    }
  }
  for (const r of [...s.records, ...s.events]) if (!works.has(r.workId)) ctx.addIssue({ code: 'custom', message: 'An entry references a missing title.' });
  for (const l of s.lists) {
    unique(l.workIds, 'list titles');
    if (l.workIds.some(w => !works.has(w))) ctx.addIssue({ code: 'custom', message: 'A list references a missing title.' });
  }
  for (const e of s.events) if (e.kind === 'episodes' && (!e.episodeFrom || !e.episodeTo || e.episodeTo < e.episodeFrom)) ctx.addIssue({ code: 'custom', message: 'Check the episode range.' });
});
export type Work = z.infer<typeof workSchema>;
export type LibraryRecord = z.infer<typeof recordSchema>;
export type DiaryEvent = z.infer<typeof eventSchema>;
export type LibraryList = z.infer<typeof listSchema>;
export type LibraryState = z.infer<typeof stateSchema>;
export const emptyState = (): LibraryState => ({ works: [], records: [], events: [], lists: [], applied: [] });
const recordPatch = recordSchema.omit({ workId: true, addedAt: true, updatedAt: true, deletedAt: true, reading:true }).partial().strict();
const eventInput = eventSchema.omit({ createdAt: true, updatedAt: true, deletedAt: true, source: true, listenSource:true, diaryOnly: true });
export const traktEntrySchema = z.object({ work: workSchema, event: eventSchema.omit({ createdAt: true, updatedAt: true, deletedAt: true, listenSource:true, diaryOnly: true }).extend({ source: eventSchema.shape.source.unwrap() }) }).strict();
const listInput = listSchema.omit({ updatedAt: true, deletedAt: true });
export const commandSchema = z.discriminatedUnion('op', [
  ...presentationCommands, listenBatch, transferCommand,
  z.object({op:z.literal('undo-transfer'),request:z.string().regex(/^[\w-]{1,128}$/)}).strict(),
  z.object({ op: z.literal('reconcile'), sourceId: id, work: workSchema, recordFrom: z.enum(['source', 'target']) }).strict(),
  z.object({ op: z.literal('metadata'), work: workSchema, clearProgress:z.boolean().optional() }).strict(),
  z.object({op:z.literal('advance-chapter'),workId:id,chapter:recordSchema.shape.chapter.unwrap()}).strict(),
  z.object({ op: z.literal('reading'), workId:id, reading:readingSchema }).strict(),
  z.object({op:z.literal('reading-progress'),workId:id,position:readingSchema.shape.position.unwrap(),
    note:z.string().trim().max(2000).optional(),rating:score.optional()}).strict(),
  z.object({ op: z.literal('reading-goal'), goal:preferenceSchema.shape.readingGoal.unwrap().nullable() }).strict(),
  z.object({ op: z.literal('trakt-import'), entries: z.array(traktEntrySchema).min(1).max(50) }).strict(),
  z.object({ op: z.literal('steam-wishlist-add'), works: z.array(workSchema).min(1).max(25) }).strict(),
  z.object({ op: z.literal('save'), work: workSchema, patch: recordPatch }).strict(),
  z.object({op:z.literal('batch-status'),previousRequest:id.optional(),changes:z.array(z.object({workId:id,status:z.enum(statuses)}).strict()).min(1).max(100)}).strict(),
  z.object({ op: z.literal('edit'), workId: id, patch: recordPatch }).strict(),
  z.object({ op: z.literal('remove'), workId: id, restore: z.boolean() }).strict(),
  z.object({op:z.literal('undo-entry'),request:id,workId:id,previous:recordSchema.nullable(),eventId:id.optional()}).strict(),
  z.object({ op: z.literal('log'), work: workSchema, privateStep:z.literal(true).optional(),
    extras:recordPatch.pick({favorite:true,tags:true,edition:true,platform:true}).optional(), event: eventInput, updateRating: z.boolean(), collectionEffect: z.enum(['unchanged', 'update']).optional() }).strict(),
  z.object({ op: z.literal('event'), event: eventInput }).strict(),
  z.object({ op: z.literal('event-delete'), id, restore: z.boolean() }).strict(),
  z.object({ op: z.literal('list'), list: listInput }).strict(),
  z.object({ op: z.literal('list-delete'), id, restore: z.boolean() }).strict(),
  z.object({ op: z.literal('favorites'), type: z.enum(types), workIds: z.array(id).max(1000) }).strict(),
  z.object({ op: z.literal('restore'), state: stateSchema }).strict(),
]);
export type Command = z.infer<typeof commandSchema>;
export const writeSchema = z.object({ revision: z.number().int().min(0), requestId: id, command: commandSchema }).strict();

export function applyCommand(input: LibraryState, raw: unknown, requestId: string, now = new Date().toISOString()): LibraryState {
  const command = commandSchema.parse(raw);
  if (input.applied.includes(requestId)) return input;
  // Applied IDs expire, but imported title and event IDs can outlive that window.
  const receipt='manual:transfer:'+requestId+':';
  if(input.works.some(w=>w.id.startsWith(receipt))||input.events.some(e=>e.id.startsWith('event:'+receipt)))
    throw new LibraryCommandError('This import identifier is already in use. Refresh before continuing.');
  let s = structuredClone(input);
  const requireRecord = (workId: string) => {
    const r = s.records.find(r => r.workId === workId && !r.deletedAt);
    if (!r) throw new LibraryCommandError('This title is no longer in your collection. Refresh and try again.');
    return r;
  };
  const save = (work: Work, patch: Partial<LibraryRecord>, fresh=false) => {
    const existingWork = fresh ? undefined : s.works.find(w => w.id === work.id);
    if (existingWork && existingWork.music?.kind !== work.music?.kind) throw new LibraryCommandError('Keep each music type separate.');
    if (existingWork) { if (existingWork.type !== work.type) throw new LibraryCommandError('The title category cannot change.'); if (existingWork.provider === 'manual' && work.provider === 'manual') Object.assign(existingWork, work); }
    else s.works.push(work);
    let r = fresh ? undefined : s.records.find(r => r.workId === work.id);
    if (r?.deletedAt) throw new LibraryCommandError('Restore this title in Admin → Recently removed before saving or logging it.');
    if (!r) {
      r = { workId: work.id, status: 'backlog', rating: null, visibility: 'private', favorite: null, notes: '', episodes: 0, season: 1, platform: '', hours: null, addedAt: now, updatedAt: now, deletedAt: null };
      s.records.push(r);
    }
    Object.assign(r, patch, { updatedAt: now });
    return r;
  };
  switch (command.op) {
    case 'undo-transfer': {
      if(input.applied.at(-1)!==command.request)throw new LibraryCommandError('Another edit followed this import. Refresh and review your library.');
      const prefix='manual:transfer:'+command.request+':';
      const imported=(id:string)=>id.startsWith(prefix)&&/^\d+$/.test(id.slice(prefix.length));
      const logged=(id:string)=>id.startsWith('event:')&&imported(id.slice(6));
      if(!s.works.some(w=>imported(w.id))&&!s.events.some(e=>logged(e.id)))
        throw new LibraryCommandError('This import is no longer available.');
      if(s.records.some(r=>imported(r.workId)&&r.visibility!=='private') ||
        s.events.some(e=>logged(e.id)?e.visibility!=='private':imported(e.workId)) ||
        s.lists.some(l=>l.workIds.some(imported)))throw new LibraryCommandError('Review changes before removing this import.');
      s.works=s.works.filter(w=>!imported(w.id));
      s.records=s.records.filter(r=>!imported(r.workId));
      s.events=s.events.filter(e=>!logged(e.id));
      break;
    }
    case 'transfer': {
      if(!/^[\w-]{1,128}$/.test(requestId))throw new LibraryCommandError('Choose a new import identifier.');
      const workIds=new Set(s.works.map(w=>w.id));
      const eventIds=new Set(s.events.map(e=>e.id));
      for(const [index,{row,issue,target}] of reviewRows(s,command.rows,command.history).entries()){
        if(issue)throw new LibraryCommandError('Review duplicates before importing.');
        const batchId='manual:transfer:'+requestId+':'+index;
        const workId=target??batchId;
        if(eventIds.has('event:'+batchId))throw new LibraryCommandError('This entry already exists.');
        if(!target){
          if(workIds.has(workId))throw new LibraryCommandError('This import has already been applied.');
          const work:Work={id:workId,title:row.title,type:row.type,year:row.year,provider:'manual',providerId:'',
            sourceUrl:'',poster:'',summary:'',genres:[],episodes:null,seasons:null,
            ...(row.type==='books'&&{format:'Print',book:{authors:[row.creator],...(row.isbn&&{isbn:row.isbn}),...(row.pages&&{pages:row.pages}),...(row.publisher&&{publisher:row.publisher})}}),
            ...(row.type==='music'&&{music:{kind:'album' as const,credits:[row.creator]}})};
          save(work,{visibility:'private',rating:row.rating,status:row.status,notes:row.date?'':row.review,
            ...(row.progress?(row.type==='comics'?{chapter:row.progress}:{episodes:row.progress}):{})},true);
        }
        if(row.date)s.events.push({id:'event:'+batchId,workId,date:row.date,kind:row.type==='books'?'completion':'watch',
          visibility:'private',spoiler:true,review:row.review,rating:row.rating,season:1,episodeFrom:null,episodeTo:null,createdAt:now,updatedAt:now,deletedAt:null});
      }
      break;
    }
    case 'import-listens':
      try { insertListens(s,command,now); }
      catch (error) { throw new LibraryCommandError(error instanceof Error ? error.message : 'Review your listening file.'); }
      break;
    case 'advance-chapter':
      requireRecord(command.workId).chapter=command.chapter;
      break;
    case 'reading':
      // A private position or quote must not change the public update timestamp.
      requireRecord(command.workId).reading = command.reading;
      break;
    case 'reading-progress': {
      // Patch the canonical record. The lightweight phone preview omits notes.
      const record=requireRecord(command.workId);
      const work=s.works.find(w=>w.id===command.workId);
      const reading={position:command.position,quotes:record.reading?.quotes??[]};
      if (!work?.book || !validReading(work,reading))
        throw new LibraryCommandError('Check the position against the length of this edition.');
      if (command.rating!==undefined) {
        if (record.visibility!=='private') throw new LibraryCommandError('Use Quick edit to change a public rating.');
        record.rating=command.rating;
      }
      if (command.note) {
        const notes=[record.notes,command.note].filter(Boolean).join('\n\n');
        if (notes.length>20000) throw new LibraryCommandError('Private notes are full. Shorten the note and try again.');
        record.notes=notes;
      }
      record.reading=reading;
      break;
    }
    case 'reading-goal':
      s.preferences ??= {visibleTypes:[...types]};
      if (command.goal) s.preferences.readingGoal = command.goal;
      else delete s.preferences.readingGoal;
      break;
    case 'share-recap': {
      if(!s.publishedProfile)throw new LibraryCommandError('Publish your profile before sharing a recap.');
      const card=command.card;
      if(!card)delete s.publishedProfile.recap;
      else {
        const expected=publicCounts(s,card.period,card.categories);
        if(!expected||expected.entries!==card.entries||expected.titles!==card.titles)
          throw new LibraryCommandError('Review the public counts again.');
        s.publishedProfile.recap=expected;
      }
      break;
    }
    case 'identity':
      for(const workId of command.defining)requireRecord(workId);
      s.preferences={visibleTypes:[...types],...s.preferences,defining:command.defining,targets:command.targets};
      break;
    case 'share-picks':
      if(!s.publishedProfile)throw new LibraryCommandError('Publish a profile before sharing favorites.');
      for(const workId of command.defining){
        if(!s.preferences?.defining?.includes(workId)||requireRecord(workId).visibility!=='public')
          throw new LibraryCommandError('Select saved public favorites only.');
      }
      s.publishedProfile.defining=command.defining;
      break;
    case 'artwork': {
      const item=command.artwork;
      requireRecord(item.workId);
      const prefs=s.preferences??={visibleTypes:[...types]};
      const items=(prefs.artwork??[]).filter(i=>i.workId!==item.workId);
      if(item.cover||item.backdrop||item.variant!=null)items.push(item);
      if(JSON.stringify(items).length>1600000||items.length>500)
        throw new LibraryCommandError('Private artwork is full. Remove an image before adding another.');
      prefs.artwork=items;
      break;
    }
    case 'batch-status': {
      if(command.previousRequest&&input.applied.at(-1)!==command.previousRequest)
        throw new LibraryCommandError('The library changed. Review these titles again.');
      const seen=new Set<string>();
      for(const {workId,status} of command.changes){
        const r=requireRecord(workId);
        const work=s.works.find(w=>w.id===workId);
        if(!work||work.music?.kind==='artist'||r.visibility!=='private'||seen.has(workId)||
          (s.preferences&&!s.preferences.visibleTypes.includes(work.type)))
          throw new LibraryCommandError('Select distinct, visible private titles only.');
        seen.add(workId);
        if(r.status!==status){r.status=status;r.updatedAt=now;}
      }
      break;
    }
    case 'accent': {
      const prefs = s.preferences ??= { visibleTypes:[...types] };
      if(command.scope==='workspace')prefs.accent=command.accent;
      else if(prefs.draft)prefs.draft.accent=command.accent;
      else prefs.profileAccent=command.accent;
      break;
    }
    case 'workspace':
      s.preferences = { ...s.preferences, visibleTypes: command.visibleTypes, sections: command.sections,
        ...(command.layout && { layout: command.layout }), ...(command.accent && { accent: command.accent }) };
      break;
    case 'profile-draft':
    case 'profile-publish': {
      s.preferences = { visibleTypes: [...types], ...s.preferences, draft: command.profile };
      delete s.preferences.profileAccent;
      if (command.op === 'profile-publish') {
        s.publishedProfile = {
          ...profileFields(command.profile),
          ...(s.publishedProfile?.recap && {recap:s.publishedProfile.recap}),
          ...(s.publishedProfile?.defining && {defining:s.publishedProfile.defining}),
          ...(s.publishedProfile?.featured && { featured: s.publishedProfile.featured }),
          ...(s.publishedProfile?.rightNow && { rightNow: s.publishedProfile.rightNow }),
        };
      }
      break;
    }
    case 'profile-unpublish':
      delete s.publishedProfile;
      break;
    case 'shelves': {
      if (!s.publishedProfile) throw new LibraryCommandError('Publish your profile before adding shelves.');
      const { featured, rightNow } = command;
      const active = eligibleTitles(s);
      const members = featured && eligibleTitles(s, featured.listId);
      if (rightNow.some(id => !active.has(id)) || featured?.workIds.some(id => !members?.has(id))) {
        throw new LibraryCommandError('Choose current public titles for each shelf.');
      }
      s.publishedProfile = { ...profileFields(s.publishedProfile), featured, rightNow };
      break;
    }
    case 'metadata': {
      const work = s.works.find(w => w.id === command.work.id);
      if (!work) throw new LibraryCommandError('Title not found.');
      if (work.music?.kind !== command.work.music?.kind) throw new LibraryCommandError('Keep music as a separate category.');
      if ((work.book || command.work.book) && work.type !== command.work.type) throw new LibraryCommandError('Add books as separate editions.');
      const reading = s.records.find(r => r.workId === work.id)?.reading;
      if (reading && !validReading(command.work,reading)) {
        if (!command.clearProgress) throw new LibraryCommandError('Confirm clearing incompatible progress first.');
        reading.position = null;
      }
      if (work.provider !== command.work.provider || work.providerId !== command.work.providerId) throw new LibraryCommandError('Use catalog matching to change a title’s identity.');
      if (work.provider !== 'manual' && work.type !== command.work.type) throw new LibraryCommandError('Choose the correct catalog to change this category.');
      Object.assign(work, command.work);
      if (command.work.format === undefined) delete work.format;
      break;
    }
    case 'reconcile': {
      const source = s.works.find(w => w.id === command.sourceId);
      if (!source) throw new LibraryCommandError('The original title was not found.');
      if (source.music || command.work.music) throw new LibraryCommandError('Music links cannot merge records.');
      if (source.book || command.work.book) throw new LibraryCommandError('Link an edition without merging its history.');
      const target = s.works.find(w => w.id === command.work.id);
      const aliases = [...new Set([...(command.work.aliases || []), ...(target?.aliases || []), ...(source.id===command.work.id?[...(source.aliases??[]),source.title]:[])])].filter(t => t !== command.work.title);
      const replacement = { ...command.work, aliases };
      if (source.id === replacement.id) { Object.assign(source, replacement); break; }
      const sourceRecord = s.records.find(r => r.workId === source.id);
      const targetRecord = s.records.find(r => r.workId === replacement.id);
      if (sourceRecord?.deletedAt || targetRecord?.deletedAt) throw new LibraryCommandError('Restore removed titles before merging them.');
      if (sourceRecord && targetRecord) {
        const selected = command.recordFrom === 'source' ? sourceRecord : targetRecord;
        const other = command.recordFrom === 'source' ? targetRecord : sourceRecord;
        const history = `\n\nMerged title record (${now})\n${JSON.stringify({ title: source.title, target: replacement.title, original: sourceRecord, existing: targetRecord }, null, 2)}`;
        const notes = `${selected.notes}${other.notes && other.notes !== selected.notes ? `\n\nOther title notes:\n${other.notes}` : ''}${history}`;
        if (notes.length > 20000) throw new LibraryCommandError('The combined notes exceed the limit. Export a backup and shorten notes before merging.');
        Object.assign(targetRecord, selected, { workId: replacement.id, notes, visibility: sourceRecord.visibility === 'private' || targetRecord.visibility === 'private' ? 'private' : 'public', addedAt: sourceRecord.addedAt < targetRecord.addedAt ? sourceRecord.addedAt : targetRecord.addedAt, updatedAt: now });
        s.records = s.records.filter(r => r !== sourceRecord);
      } else if (sourceRecord) { sourceRecord.workId = replacement.id; sourceRecord.updatedAt = now; }
      for (const event of s.events) if (event.workId === source.id) event.workId = replacement.id;
      for (const list of s.lists) if (list.workIds.includes(source.id)) { list.workIds = [...new Set(list.workIds.map(id => id === source.id ? replacement.id : id))]; if(list.captions)list.captions=list.captions.filter(c=>c.workId!==source.id); list.updatedAt = now; }
      s.works = s.works.filter(w => w.id !== source.id);
      if (target) Object.assign(target, replacement); else s.works.push(replacement);
      break;
    }
    case 'trakt-import': {
      for (const { work, event } of command.entries) {
        if (work.id !== event.workId || !['movies', 'tv'].includes(work.type) || work.provider !== 'tmdb' || event.rating !== null || event.review || event.visibility !== 'private' || event.spoiler || (work.type === 'movies' ? event.kind !== 'watch' : !['watch', 'episodes'].includes(event.kind))) throw new LibraryCommandError('Check the imported watch event.');
        if (s.events.some(e => (work.type === 'tv' && event.kind === 'watch' && e.workId === work.id && e.source?.provider === 'trakt') || e.id === event.id || (e.source?.account === event.source.account && e.source?.eventId === event.source.eventId))) continue;
        const existing = s.records.find(r => r.workId === work.id);
        if (existing?.deletedAt) continue; // A later import must not resurrect a deliberate removal.
        if (!s.works.some(w => w.id === work.id)) s.works.push(work);
        if (!existing) s.records.push({ workId: work.id, status: work.type === 'movies' ? 'completed' : 'active', rating: null, visibility: 'private', favorite: null, notes: '', episodes: 0, season: 1, platform: '', hours: null, addedAt: now, updatedAt: now, deletedAt: null });
        if (existing?.status === 'backlog') { existing.status = work.type === 'movies' ? 'completed' : 'active'; existing.updatedAt = now; }
        s.events.push({ ...event, createdAt: now, updatedAt: now, deletedAt: null });
      }
      break;
    }
    case 'steam-wishlist-add': {
      if (Math.max(s.works.length, s.records.length) + command.works.length > 5000)
        throw new LibraryCommandError('Library capacity exceeded.');
      for (const work of command.works) {
        if (work.type !== 'games' || work.provider !== 'igdb' || !/^[1-9]\d{0,11}$/.test(work.providerId) ||
            work.id !== 'igdb:game:' + work.providerId || s.works.some(w => w.id === work.id) ||
            s.records.some(r => r.workId === work.id)) throw new LibraryCommandError('Expected a new IGDB game.');
        save(work, { status: 'wishlist', visibility: 'private' });
      }
      break;
    }
    case 'save': save(command.work, command.patch); break;
    case 'edit': Object.assign(requireRecord(command.workId), command.patch, { updatedAt: now }); break;
    case 'remove': {
      const r = s.records.find(r => r.workId === command.workId);
      if (!r) throw new LibraryCommandError('Title not found.');
      if (command.restore && r.deletedAt) r.visibility = 'private';
      r.deletedAt = command.restore ? null : now; r.updatedAt = now;
      break;
    }
    case 'undo-entry': {
      const r=requireRecord(command.workId);
      if (input.applied.at(-1)!==command.request || (command.previous && command.previous.workId!==r.workId))
        throw new LibraryCommandError('Your library changed. Refresh before editing this title.');
      if (command.eventId) {
        const event=s.events.find(e=>e.id===command.eventId && e.workId===r.workId && !e.deletedAt && !e.source && !e.listenSource);
        if (!event) throw new LibraryCommandError('This diary entry cannot be undone.');
        event.deletedAt=now;
      }
      if (command.previous) s.records[s.records.indexOf(r)]=command.previous;
      else { r.deletedAt=now; r.visibility='private'; }
      break;
    }
    case 'log': {
      if (command.event.workId !== command.work.id) throw new LibraryCommandError('The diary title does not match.');
      if (s.events.some(e => e.id === command.event.id)) throw new LibraryCommandError('This event already exists.');
      const {event}=command;
      if (event.kind==='episodes' && !['anime','tv'].includes(command.work.type))
        throw new LibraryCommandError('Choose a series for episode tracking.');
      if (event.kind==='session' && !event.minutes) throw new LibraryCommandError('Enter the session length.');
      if (command.privateStep) {
        const record=requireRecord(event.workId);
        const title=s.works.find(w=>w.id===record.workId);
        if (record.status!=='active' || event.visibility!=='private' || command.extras || command.updateRating || title?.type!==command.work.type)
          throw new LibraryCommandError('Refresh the current progress before continuing.');
        if (event.kind==='episodes' && record.season===event.season && event.episodeFrom===record.episodes+1 && event.episodeFrom===event.episodeTo)
          record.episodes++;
        else if (event.kind!=='listen' && event.kind!=='session') throw new LibraryCommandError('Check the next step.');
        s.events.push({...event,diaryOnly:true,createdAt:now,updatedAt:now,deletedAt:null});
        break;
      }
      if (command.collectionEffect === 'unchanged') {
        requireRecord(command.work.id);
        if (command.updateRating || command.extras) throw new LibraryCommandError('Choose a collection update before changing the current rating.');
        s.events.push({ ...command.event, diaryOnly: true, createdAt: now, updatedAt: now, deletedAt: null });
        break;
      }
      const r = save(command.work, command.extras ?? {});
      if (command.event.kind === 'episodes') {
        if (event.season>r.season || (event.season===r.season && event.episodeTo!>r.episodes)) {
          r.episodes=event.episodeTo!; r.season=event.season;
        }
        if (r.status!=='completed') r.status='active';
      } else if (event.kind==='session' || event.kind==='season') {
        if (r.status!=='completed') r.status='active';
      } else r.status = 'completed';
      // An unrated diary entry must never implicitly clear a collection rating.
      // Explicit clearing belongs to the collection editor.
      if (command.updateRating && command.event.rating != null) r.rating = command.event.rating;
      s.events.push({ ...command.event, createdAt: now, updatedAt: now, deletedAt: null }); break;
    }
    case 'event': {
      const e = s.events.find(e => e.id === command.event.id && !e.deletedAt);
      if (!e || e.workId !== command.event.workId) throw new LibraryCommandError('Diary entry not found.');
      Object.assign(e, command.event, { updatedAt: now }); break;
    }
    case 'event-delete': {
      const e = s.events.find(e => e.id === command.id);
      if (!e) throw new LibraryCommandError('Diary entry not found.');
      if (command.restore) {
        if (!e.deletedAt) break;
        e.visibility = 'private';
      }
      e.deletedAt = command.restore ? null : now; e.updatedAt = now; break;
    }
    case 'list': {
      if (new Set(command.list.workIds).size !== command.list.workIds.length) throw new LibraryCommandError('A title can appear only once in a list.');
      const l = s.lists.find(l => l.id === command.list.id);
      if (l?.deletedAt) throw new LibraryCommandError('Restore this list in Admin → Recently removed before editing it.');
      if (l) Object.assign(l, command.list, { updatedAt: now, captions:command.list.captions??l.captions?.filter(c=>command.list.workIds.includes(c.workId)) });
      else s.lists.push({ ...command.list, updatedAt: now, deletedAt: null }); break;
    }
    case 'list-delete': {
      const l = s.lists.find(l => l.id === command.id);
      if (!l) throw new LibraryCommandError('List not found.');
      if (command.restore) {
        if (!l.deletedAt) break;
        l.visibility = 'private';
      }
      l.deletedAt = command.restore ? null : now; l.updatedAt = now; break;
    }
    case 'favorites': {
      if (new Set(command.workIds).size !== command.workIds.length) throw new LibraryCommandError('Duplicate favorite.');
      for (const workId of command.workIds) {
        requireRecord(workId);
        if (!s.works.some(w => w.id === workId && w.type === command.type)) throw new LibraryCommandError('Favorites must belong to the selected category.');
      }
      for (const r of s.records) if (s.works.find(w => w.id === r.workId)?.type === command.type) {
        const nextRank = command.workIds.indexOf(r.workId) + 1 || null;
        if (!r.deletedAt && r.favorite !== nextRank) {
          r.favorite = nextRank;
          r.updatedAt = now;
        }
      }
      break;
    }
    case 'restore': s = structuredClone(command.state); break;
  }
  s.applied = [...input.applied.filter(v => v !== requestId).slice(-99), requestId];
  if(s.preferences?.defining) s.preferences.defining=s.preferences.defining.filter(id=>s.records.some(r=>r.workId===id&&!r.deletedAt));
  if (s.publishedProfile) s.publishedProfile = currentProfile(s, s.publishedProfile);
  delete s.overview; // The public overview is derived from current owner records on every save.
  if ((['profile-draft','profile-publish','artwork','transfer','import-listens'].includes(command.op)) && new TextEncoder().encode(JSON.stringify(s)).length > maxUploadBytes-4096)
    throw new LibraryCommandError('This change would exceed the restore size limit. Reduce the upload size first.');
  return stateSchema.parse(s);
}

// This is the only public DTO. Each item must be explicitly marked public;
// private owner notes, hours, progress, platform details and mutation IDs stay private.
export function publishState(s: LibraryState): LibraryState {
  const records = s.records.filter(r => !r.deletedAt && r.visibility === 'public').map(publicRecord);
  const events = s.events.filter(e => !e.deletedAt && e.visibility === 'public').map(publicEvent);
  const lists = s.lists.filter(l => !l.deletedAt && l.visibility === 'public').map(publicList);
  const ids = new Set([...records.map(r => r.workId), ...events.map(e => e.workId), ...lists.flatMap(l => l.workIds)]);
  const sharedRecords = new Set(records.map(record => record.workId));
  const overview = overviewSchema.parse(Object.fromEntries(types.map(type => {
    const selection = rankOverviewPicks(s, type);
    const workIds = selection.records.map(record => record.workId).filter(id => sharedRecords.has(id));
    return [type, { label: workIds.length ? selection.label : 'Recently watched / finished', workIds }];
  })));
  return {
    works: s.works.filter(w => ids.has(w.id)).map(publicWork), records, events, lists, applied: [], overview,
    ...(s.publishedProfile && { publishedProfile: currentProfile(s, s.publishedProfile) }),
  };
}

export type Filters = { musicKind?:string; type?: string; q?: string; genre?: string; status?: string; rating?: string; decade?: string; year?: string; sort?: string; list?: string; page?: string; view?: string };
export function browse(s: LibraryState, f: Filters, pageSize = 48) {
  const membership = f.list ? s.lists.find(l => l.id === f.list && !l.deletedAt)?.workIds ?? [] : null;
  const records = new Map(s.records.filter(r => !r.deletedAt).map(r => [r.workId, r]));
  const scoped = s.works.filter(w => (membership ? membership.includes(w.id) : records.has(w.id)) && (!f.type || f.type === 'all' || w.type === f.type)
    && (f.type !== 'music' || !f.musicKind || f.musicKind === w.music?.kind));
  const genres = new Map<string, number>();
  for (const w of scoped) for (const genre of w.genres) genres.set(genre, (genres.get(genre) ?? 0) + 1);
  let result = scoped.filter(w => {
    const r = records.get(w.id);
    return (!f.q || matchesTitle(w, f.q)) &&
      (!f.genre || w.genres.includes(f.genre)) && (!f.status || f.status === 'all' || r?.status === f.status) &&
      (!f.decade || (w.year != null && Math.floor(w.year / 10) * 10 === Number(f.decade))) &&
      (!f.year || String(w.year) === f.year) &&
      (!f.rating || (f.rating === 'unrated' ? r?.rating == null : f.rating === 'rated' ? r?.rating != null : f.rating.startsWith('exact:') ? r?.rating === Number(f.rating.slice(6)) : r?.rating != null && r.rating >= Number(f.rating.startsWith('min:') ? f.rating.slice(4) : f.rating)));
  });
  const title = (a: Work, b: Work) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  const nullable = (a: number | null | undefined, b: number | null | undefined, reverse: boolean) => a == null ? b == null ? 0 : 1 : b == null ? -1 : reverse ? b - a : a - b;
  result.sort((a, b) => {
    const ra = records.get(a.id), rb = records.get(b.id);
    let cmp = 0;
    switch (f.sort) {
      case 'highest': case 'lowest': cmp = nullable(ra?.rating, rb?.rating, f.sort === 'highest'); break;
      case 'newest': case 'oldest': cmp = nullable(a.year, b.year, f.sort === 'newest'); break;
      case 'title': break;
      case 'updated': cmp = (rb?.updatedAt ?? '').localeCompare(ra?.updatedAt ?? ''); break;
      default: cmp = membership ? membership.indexOf(a.id) - membership.indexOf(b.id) : nullable(ra?.favorite, rb?.favorite, false); break;
    }
    return cmp || title(a, b);
  });
  const total = result.length, pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.max(1, Number.parseInt(f.page || '1') || 1));
  result = result.slice((page - 1) * pageSize, page * pageSize);
  return { works: result, total, page, pages, genres: [...genres].sort((a, b) => a[0].localeCompare(b[0])), years: [...new Set(scoped.flatMap(w => w.year ? [w.year] : []))].sort((a, b) => b - a) };
}

export const backupSchema = z.discriminatedUnion('version', [
  z.object({ format: z.enum(['media-library', 'aziz-library']), version: z.literal(1), exportedAt: stamp,
    state: stateSchema.refine(s => !s.preferences && !s.publishedProfile, 'Presentation fields require backup version 2.') }).strict(),
  z.object({ format: z.literal('media-library'), version: z.literal(2), exportedAt: stamp, state: stateSchema }).strict(),
]);
export function exportBackup(state: LibraryState) { return { format: 'media-library' as const, version: 2 as const, exportedAt: new Date().toISOString(), state }; }

// File review also accepts legacy indented exports. Request limits are in
// encoded bytes and cover the restore envelope, including the revision.
export const maxRestoreBytes = 32_000_000;
export const maxBackupFileBytes = 2 * maxRestoreBytes;
export const maxUploadBytes = 6_000_000;
export async function encodeRestore(payload: string) {
  const file = new Blob([payload], { type: 'application/json' });
  if (file.size > maxRestoreBytes) throw new Error('This library exceeds the 32 MB browser restore limit. Keep the backup for offline recovery.');
  if (file.size < 4_000_000) return file;
  const compressed = await new Response(file.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  if (compressed.size > maxUploadBytes) throw new Error('The compressed backup exceeds the 6 MB upload limit. Keep the backup for offline recovery.');
  return compressed.slice(0, compressed.size, 'application/gzip');
}
export function csv(state: LibraryState) {
  const quote = (v: unknown) => '"' + String(v ?? '').replace(/^(?:\s*[=+@\-]|[\t\r\n])/, "'$&").replace(/"/g, '""') + '"';
  return [['Title', 'Type', 'Year', 'Status', 'My rating', 'Episodes', 'Platform', 'Hours', 'Visibility', 'Format','Authors','Publisher','Edition','ISBN','Pages','Duration seconds','Music type','Credits','Release edition'], ...state.records.filter(r => !r.deletedAt).map(r => {
    const w = state.works.find(w => w.id === r.workId)!;
    return [w.title, w.type, w.year, r.status, r.rating, r.episodes, r.platform, r.hours, r.visibility, w.format,
      w.book?.authors.join('; '),w.book?.publisher,w.book?.edition,w.book?.isbn,w.book?.pages,w.book?.seconds,w.music?.kind,w.music?.credits.join('; '),w.music?.edition];
  })].map(row => row.map(quote).join(',')).join('\r\n');
}
