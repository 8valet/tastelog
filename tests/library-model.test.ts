import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { reviewBackup, restoredLibrary, sharingCounts } from '../lib/library/backup.ts';
import { encodeRestore, maxBackupFileBytes, maxRestoreBytes, maxUploadBytes } from '../lib/library/model.ts';
import assert from 'node:assert/strict';
import { applyCommand, backupSchema, browse, csv, emptyState, exportBackup, publishState, types, typeNames, type LibraryState, type Work } from '../lib/library/model.ts';
import { browseDiary, duplicateCandidates, overviewPicks } from '../lib/library/discovery.ts';
import { pickTitle, plannedTitles } from '../lib/library/roulette.ts';
const work = (id = 'manual:a', overrides: Partial<Work> = {}): Work => ({ id, type: 'movies', title: 'A film', year: 2020, poster: '', genres: ['Drama'], episodes: null, seasons: null, summary: '', provider: 'manual', providerId: '', sourceUrl: '', ...overrides });
const save = (s: LibraryState, w = work(), patch = {}, request = crypto.randomUUID()) => applyCommand(s, { op: 'save', work: w, patch }, request);
const event = { id: 'event:1', workId: 'manual:a', date: null, rating: 4, review: 'Private review', spoiler: false, visibility: 'private', kind: 'watch', episodeFrom: null, episodeTo: null, season: 1 };

test('Private cover choices and profile drafts survive backup without changing a shared work',()=>{
  const initial=save(emptyState(),work(),{visibility:'public'});
  const artwork={workId:work().id,variant:3};
  const saved=applyCommand(initial,{op:'artwork',artwork},crypto.randomUUID());
  const profile={name:'Studio',tagline:'Private draft',bio:'',showStats:true,shelves:{movies:{name:'At dusk',description:'Fictional films'}}};
  const draft=applyCommand(saved,{op:'profile-draft',profile},crypto.randomUUID());
  const restored=backupSchema.parse(JSON.parse(JSON.stringify(exportBackup(draft)))).state;
  assert.deepEqual(restored.preferences?.artwork,[artwork]);
  assert.deepEqual(restored.preferences?.draft,profile);
  assert.deepEqual(publishState(restored),publishState(initial));
  for(const cover of ['https://example.test/private.jpg','data:image/svg+xml;base64,PHN2Zw==','data:image/jpeg;base64,/9j/'+ 'A'.repeat(160000)]){
    assert.throws(()=>applyCommand(draft,{op:'artwork',artwork:{...artwork,cover}},crypto.randomUUID()));
  }
  const cleared=applyCommand(restored,{op:'artwork',artwork:{workId:work().id}},crypto.randomUUID());
  assert.deepEqual(cleared.preferences?.artwork,[]);
});

test('A private batch rejects duplicate or hidden records and cannot undo a newer change',()=>{
  const original=save(emptyState(),work(),{notes:'Private notes'});
  const change={workId:work().id,status:'paused'};
  const update={op:'batch-status',changes:[change]};
  const request=crypto.randomUUID();
  const saved=applyCommand(original,update,request);
  assert.equal(saved.records[0].notes,'Private notes');
  assert.equal(saved.events.length,0);
  assert.equal(applyCommand(saved,update,request),saved);
  assert.throws(()=>applyCommand(original,{op:'batch-status',changes:[change,change]},request));
  assert.throws(()=>applyCommand({...original,preferences:{visibleTypes:['tv']}},update,request));
  const next=applyCommand(saved,{op:'edit',workId:work().id,patch:{status:'completed'}},crypto.randomUUID());
  assert.throws(()=>applyCommand(next,{...update,previousRequest:request},crypto.randomUUID()));
  assert.equal(next.records[0].status,'completed');
});

test('A short remaining audiobook step reaches the exact duration without marking a completion',()=>{
  const book=work('manual:audio',{type:'books',format:'Audiobook',book:{authors:['A. Lee'],seconds:125}});
  const state=save(emptyState(),book,{status:'active'});
  const near=applyCommand(state,{op:'reading',workId:book.id,reading:{position:{unit:'seconds',value:120},quotes:[]}},crypto.randomUUID());
  const step=stepFor(book,near.records[0],'2026-01-01','preview');
  assert.ok(step);
  const end=applyCommand(near,step.command,crypto.randomUUID());
  assert.equal(end.records[0].reading?.position?.value,125);
  assert.equal(end.records[0].status,'active');
  assert.equal(stepFor(book,end.records[0],'2026-01-01','preview'),null);
});

test('removed public games require explicit private restoration before saving or logging', () => {
  const game = work('manual:a', { type: 'games' });
  const shared = save(emptyState(), game, { status: 'active', visibility: 'public', rating: 4, notes: 'private note' });
  const removed = applyCommand(shared, { op: 'remove', workId: game.id, restore: false }, 'remove');
  const log = { op: 'log', work: game, updateRating: false, event: { ...event, kind: 'completion' } };
  assert.throws(() => save(removed, game, { status: 'wishlist' }), /Recently removed/);
  assert.throws(() => applyCommand(removed, log, 'private-log'), /Recently removed/);
  assert.equal(publishState(removed).records.length, 0);
  const restored = applyCommand(removed, { op: 'remove', workId: game.id, restore: true }, 'restore');
  assert.equal(restored.records[0].visibility, 'private');
  const logged = applyCommand(restored, log, 'private-log');
  assert.equal(logged.records[0].rating, 4);
  assert.equal(logged.records[0].notes, 'private note');
  assert.equal(publishState(logged).records.length, 0);
  assert.equal(publishState(logged).events.length, 0);
  const republished = applyCommand(logged, { op: 'edit', workId: game.id, patch: { visibility: 'public' } }, 'share');
  assert.equal(publishState(republished).records.length, 1);
  assert.equal(publishState(republished).events.length, 0);
});

const printBook = () => work('manual:orchard', { type:'books', format:'Print', title:'Orchard', book:{
  authors:['Renée Ávila','Kai North'], isbn:'978-0-306-40615-7', pages:300, edition:'Paperback', publisher:'Larch',
} });

test('Open Library keeps work and edition IDs distinct and handles ambiguity, throttling and timeouts',async()=>{
  const {createBookCatalog}=await import('../lib/library/catalog-books.ts');
  const {bookResults}=await import('./fixtures/books-catalog.mjs');
  let count=0;
  const lookup=createBookCatalog(()=> 'owner@example.test', async url=>{
    assert.equal(new URL(String(url)).hostname,'openlibrary.org');
    count++;
    return Response.json(bookResults);
  });
  const choices=await lookup.search('birch');
  assert.equal(choices.length,2);
  assert.deepEqual(choices.map(c=>c.openLibrary.edition),['OL111M','OL222M']);
  assert.equal(choices[1].openLibrary.work,'OL222W');
  assert.equal(choices[1].isbn,undefined);
  assert.equal(choices[0].isbn,'9780306406157');
  assert.equal('poster' in choices[0],false);
  await lookup.search('birch');
  assert.equal(count,1);
  await assert.rejects(lookup.search('different'));
  const offline=createBookCatalog(()=>'',async()=>{throw new Error('unexpected network');});
  assert.equal(offline.available(),false);
  await assert.rejects(offline.search('birch'),/disabled/);
  await assert.rejects(createBookCatalog(()=> 'owner@example.test',async()=>new Response('',{status:429})).search('birch'));
  await assert.rejects(createBookCatalog(()=> 'owner@example.test',async()=>{throw new DOMException('expired','TimeoutError');}).search('birch'));
  await assert.rejects(lookup.details('../other'));
});

test('book editions validate ISBN and remain separate from comics and older overviews', () => {
  const book=printBook();
  const first=save(emptyState(),book);
  assert.equal(first.works[0].book?.isbn,'9780306406157');
  for(const isbn of ['0-306-40615-3','9780306406159','123','9780000000000']) {
    assert.throws(()=>save(emptyState(),{...book,book:{...book.book!,isbn}}));
  }
  assert.equal(save(emptyState(),{...book,book:{...book.book!,isbn:'0 306 40615 2'}}).works[0].book?.isbn,'0306406152');
  const library=save(first,work('manual:manga',{type:'comics',title:'Orchard'}));
  assert.deepEqual(duplicateCandidates(library),[]);
  const old=JSON.parse(JSON.stringify(exportBackup(publishState(library))));
  delete old.state.overview.books;
  assert.deepEqual(backupSchema.parse(old).state.overview?.books.workIds,[]);
  assert.throws(()=>applyCommand(first,{op:'metadata',work:{...book,type:'comics',book:undefined}},'change'));
});

test('A phone reading update preserves quotes, appends private notes and cannot rerate public books',()=>{
  const book=printBook();
  const state=save(emptyState(),book,{visibility:'private',status:'active',notes:'Before'});
  const first=applyCommand(state,{op:'reading',workId:book.id,reading:{position:null,quotes:[{text:'Kept',reference:'p. 1'}]}},'quotes');
  const command={op:'reading-progress',workId:book.id,position:{unit:'pages',value:34},note:'New note',rating:4};
  const result=applyCommand(first,command,'read');
  const record=result.records[0];
  assert.equal(record.reading?.position?.value,34);
  assert.equal(record.reading?.quotes[0].text,'Kept');
  assert.equal(record.status,'active');
  assert.equal(record.notes,'Before\n\nNew note');
  assert.equal(record.rating,4);
  assert.equal(result.events.length,0);
  assert.throws(()=>applyCommand(first,{...command,position:{unit:'pages',value:301}},'invalid'));
  const shared=applyCommand(result,{op:'edit',workId:book.id,patch:{visibility:'public'}},'share');
  assert.throws(()=>applyCommand(shared,{...command,rating:2},'rating'));
  const next=applyCommand(shared,{...command,position:{unit:'pages',value:43},rating:undefined},'read-more');
  assert.deepEqual(publishState(shared),publishState(next));
  assert.equal(next.records[0].reading?.position?.value,43);
});

test('Switching edition never silently converts a page to a listening minute', () => {
  const book=printBook();
  const initial=save(emptyState(),book,{visibility:'public',notes:'PRIVATE NOTES'});
  const change=(value:number,unit:string)=>({op:'reading',workId:book.id,reading:{position:{unit,value},quotes:[{text:'PRIVATE QUOTE',reference:'p. 39'}]}});
  const active=applyCommand(initial,change(40,'pages'),'reading');
  assert.deepEqual(publishState(active),publishState(initial));
  assert.equal(active.events.length,0);
  for(const command of [change(301,'pages'),change(-1,'pages'),change(1,'seconds'),change(25,'percent')]) {
    assert.throws(()=>applyCommand(active,command,'bad'));
  }
  const backup=exportBackup(structuredClone(active));
  backup.state.records[0].reading!.position!.value=500;
  assert.equal(backupSchema.safeParse(backup).success,false);
  const edit={op:'metadata',work:{...book,format:'Audiobook',book:{authors:['Renée Ávila'],seconds:3600}}};
  assert.throws(()=>applyCommand(active,edit,'edit'));
  const audio=applyCommand(active,{...edit,clearProgress:true},'confirmed');
  assert.equal(audio.records[0].reading?.position,null);
  assert.equal(audio.records[0].reading?.quotes[0].text,'PRIVATE QUOTE');
  assert.equal(applyCommand(audio,change(900,'seconds'),'listen').records[0].reading?.position?.value,900);
  const ebook=save(emptyState(),{...book,format:'Ebook',book:{authors:[]}});
  assert.equal(applyCommand(ebook,change(25,'percent'),'percent').records[0].reading?.position?.value,25);
  assert.throws(()=>applyCommand(ebook,change(101,'percent'),'bad'));
});

test('Two intentional reads count twice and a retried completion counts once', async () => {
  const {readingStats}=await import('../lib/library/books.ts');
  const book=printBook();
  let state=save(emptyState(),book,{status:'completed',visibility:'public',rating:5});
  state=applyCommand(state,{op:'reading-goal',goal:{year:2026,target:24}},'goal');
  const log=(id:string,date:string)=>({op:'log',work:book,updateRating:false,collectionEffect:'unchanged',
    event:{...event,workId:book.id,kind:'completion',id,date}});
  assert.deepEqual(readingStats(state,2026),{reads:0,editions:0});
  for (const id of ['one','two','two']) state=applyCommand(state,log(id,id==='one'?'2026-01-01':'2026-12-31'),id);
  assert.deepEqual(readingStats(state,2026),{reads:2,editions:1});
  assert.equal(state.records[0].rating,5);
  assert.equal(publishState(state).preferences,undefined);
  assert.deepEqual(publishState(state).events,[]);
  state=applyCommand(state,{op:'event',event:log('one','2025-12-31').event},'earlier');
  assert.equal(readingStats(state,2025).reads,1);
  state=applyCommand(state,{op:'event-delete',id:'two',restore:false},'delete');
  assert.equal(readingStats(state,2026).reads,0);
  assert.equal(applyCommand(state,{op:'reading-goal',goal:null},'off').preferences?.readingGoal,undefined);
  assert.throws(()=>applyCommand(state,log('undated',''),'bad'));
});

test('A book can be found by author after a backup round trip', () => {
  const state=save(emptyState(),printBook(),{status:'backlog',visibility:'public'});
  const restored=restoredLibrary(backupSchema.parse(exportBackup(state)).state,false);
  assert.equal(browse(restored,{q:'Renee Avila'}).total,1);
  assert.equal(browse(publishState(restored),{q:'Avila'}).total,0);
  assert.equal(browse(publishState(state),{q:'kai'}).total,1);
  assert.equal(plannedTitles(state,types).length,1);
  assert.match(csv(state),/"Print","Renée Ávila; Kai North","Larch","Paperback","9780306406157"/);
});

test('Manga & Comics works keep optional validated formats across browsing, sharing and backup', () => {
  assert.deepEqual(types, ['movies', 'tv', 'anime', 'games', 'comics', 'books', 'music']);
  assert.equal(typeNames.comics, 'Manga & Comics');
  let state = emptyState();
  for (const [index, rawFormat] of ['Manga', 'Manhwa', 'Comics', '  Webtoon  '].entries()) {
    const format = rawFormat.trim();
    state = save(state, work(`manual:comic:${index}`, { type: 'comics', format: rawFormat, title: `Reading ${format}` }));
  }
  state.records[0].visibility = 'public';
  assert.deepEqual(browse(state, { type: 'comics' }).works.map(w => w.format), ['Comics', 'Manga', 'Manhwa', 'Webtoon']);
  assert.deepEqual(publishState(state).works.map(w => w.format), ['Manga']);
  assert.deepEqual(backupSchema.parse(exportBackup(state)).state, state);
  assert.equal(backupSchema.safeParse({ ...exportBackup(state), state: { ...state, works: [{ ...state.works[0], format: ' '.repeat(1) }] } }).success, false);
  assert.equal(backupSchema.safeParse({ ...exportBackup(state), state: { ...state, works: [{ ...state.works[0], format: 'x'.repeat(81) }] } }).success, false);
  const legacy = structuredClone(exportBackup(state));
  delete legacy.state.works[0].format;
  assert.equal(backupSchema.parse(legacy).state.works[0].format, undefined);
  assert.match(csv(state), /^"Title","Type","Year","Status","My rating","Episodes","Platform","Hours","Visibility","Format"/);
  assert.match(csv(state), /"Reading Manga","comics","2020","backlog","","0","","","public","Manga"/);
});

test('metadata edits can clear an optional comic format', () => {
  const state = save(emptyState(), work('manual:comic:clear', { type: 'comics', format: 'Manhwa' }));
  const updated = structuredClone(state.works[0]);
  delete updated.format;
  const result = applyCommand(state, { op: 'metadata', work: updated }, 'metadata:clear-format');
  assert.equal(result.works[0].format, undefined);
});

test('roulette selects only saved, non-deleted planned titles in the chosen categories', () => {
  let state = emptyState();
  for (const type of ['movies', 'tv', 'anime', 'games'] as const) state = save(state, work(`manual:${type}`, { type }), { status: 'backlog' });
  for (const status of ['active', 'completed', 'wishlist', 'paused', 'dropped']) state = save(state, work(`manual:${status}`), { status });
  state = save(state, work('manual:deleted'), { status: 'backlog' });
  state.records.find(record => record.workId === 'manual:deleted')!.deletedAt = new Date().toISOString();
  state.works.push(work('manual:unsaved'));
  const before = structuredClone(state);
  assert.deepEqual(plannedTitles(state, ['movies', 'games']).map(w => w.id), ['manual:movies', 'manual:games']);
  assert.deepEqual(plannedTitles(state, ['tv', 'anime']).map(w => w.id), ['manual:tv', 'manual:anime']);
  assert.deepEqual(plannedTitles(state, []), []);
  assert.equal(plannedTitles(state, ['movies', 'tv', 'anime', 'games']).length, 4);
  assert.deepEqual(state, before);
});

test('roulette draws from beyond the first collection page with equal selection intervals', () => {
  let state = emptyState();
  for (let index = 0; index < 60; index++) state = save(state, work(`manual:roulette:${index}`), { status: 'backlog' });
  const before = structuredClone(state);
  const candidates = plannedTitles(state, ['movies']);
  assert.equal(candidates.length, 60);
  assert.equal(pickTitle(candidates, () => 0)?.id, 'manual:roulette:0');
  assert.equal(pickTitle(candidates, () => 1 - Number.EPSILON)?.id, 'manual:roulette:59');
  for (let index = 0; index < candidates.length; index++) assert.equal(pickTitle(candidates, () => (index + .5) / candidates.length)?.id, candidates[index].id);
  assert.equal(pickTitle([], () => { throw new Error('No random draw needed'); }), null);
  assert.equal(pickTitle([candidates[0]], () => .999), candidates[0]);
  assert.equal(pickTitle(candidates, () => .5), pickTitle(candidates, () => .5));
  assert.deepEqual(state, before);
});

test('an unrated watch preserves the current rating even if an older client requests an update', () => {
  let s = save(emptyState(), work(), { rating: 4.5, status: 'completed' });
  s = applyCommand(s, { op: 'log', work: work(), event: { ...event, rating: null }, updateRating: true }, 'unrated-watch');
  assert.equal(s.records[0].rating, 4.5); assert.equal(s.events[0].rating, null);
  s = applyCommand(s, { op: 'edit', workId: work().id, patch: { rating: null } }, 'explicit-clear');
  assert.equal(s.records[0].rating, null);
});

test('catalog reconciliation preserves conflicts privately, repeat watches, list order and undo backups', () => {
  let s = save(emptyState(), work(), { rating: 3, notes: 'Source notes', status: 'active', favorite: 1 });
  const target = work('mal:anime:1', { type: 'anime', title: 'Canonical title', provider: 'mal', providerId: '1', aliases: ['A film'] });
  s = save(s, target, { rating: 5, status: 'completed', visibility: 'public', notes: 'Target notes' });
  s = applyCommand(s, { op: 'log', work: work(), event, updateRating: false }, 'source-watch');
  s = applyCommand(s, { op: 'log', work: target, event: { ...event, workId: target.id, id: 'event:2' }, updateRating: false }, 'target-watch');
  s = applyCommand(s, { op: 'list', list: { id: 'list:merge', name: 'Favorites', description: '', visibility: 'private', workIds: [work().id, target.id] } }, 'merge-list');
  const before = structuredClone(s);
  s = applyCommand(s, { op: 'reconcile', sourceId: work().id, work: target, recordFrom: 'target' }, 'merge');
  assert.equal(s.works.length, 1); assert.equal(s.records.length, 1); assert.equal(s.records[0].rating, 5);
  assert.equal(s.records[0].visibility, 'private'); assert.ok(s.records[0].notes.includes('Source notes')); assert.ok(s.records[0].notes.includes('"rating": 3'));
  assert.equal(s.events.length, 2); assert.ok(s.events.every(e => e.workId === target.id)); assert.deepEqual(s.lists[0].workIds, [target.id]);
  assert.ok(!JSON.stringify(publishState(s)).includes('Source notes'));
  s = applyCommand(s, { op: 'restore', state: before }, 'undo-merge'); assert.deepEqual(s.works, before.works); assert.deepEqual(s.events, before.events);
  const matched = applyCommand(before, { op: 'reconcile', sourceId: work().id, work: { ...target, id: 'mal:anime:2', providerId: '2' }, recordFrom: 'source' }, 'new-match');
  assert.equal(matched.records.find(r => r.workId === 'mal:anime:2')!.rating, 3);
  assert.throws(() => applyCommand(before, { op: 'metadata', work: { ...target, providerId: '9' } }, 'bad-identity'));
});

test('alternate-title search, exact half-star filtering, diary ranges and reviewed duplicate suggestions', () => {
  let s = save(emptyState(), work(), { rating: 3.5, status: 'completed' });
  s = save(s, work('anime:alias', { title: 'Japanese name', type: 'anime', aliases: ['Éternal Sunshine'], year: 2021 }), { rating: 5, status: 'backlog' });
  assert.equal(browse(s, { q: 'eternal sunshine' }).works[0].id, 'anime:alias');
  assert.equal(browse(s, { rating: 'exact:3.5' }).works[0].id, work().id);
  s = applyCommand(s, { op: 'log', work: work(), event: { ...event, date: '2026-10-01' }, updateRating: false }, 'diary-range');
  s = applyCommand(s, { op: 'log', work: work(), event: { ...event, id: 'undated' }, updateRating: false }, 'diary-undated');
  assert.equal(browseDiary(s, { from: '2026-10-01', to: '2026-10-01' }).total, 1);
  assert.equal(browseDiary(s, { from: '2026-10-02' }).total, 0);
  assert.equal(browseDiary(s, { type: 'games' }).total, 0);
  assert.equal(browseDiary(s, {}, 1).pages, 2);
  assert.equal(overviewPicks(s, 'anime').records.length, 0);
  s = save(s, work('duplicate', { title: 'A film', type: 'anime' }), {});
  assert.equal(duplicateCandidates(s).length, 1);
});

test('backlog, completion and current ratings never manufacture a dated diary event', () => {
  let s = save(emptyState()); assert.equal(s.records[0].visibility, 'private'); assert.equal(s.records[0].rating, null);
  s = applyCommand(s, { op: 'edit', workId: work().id, patch: { status: 'completed', rating: 4.5 } }, 'rating:1');
  assert.equal(s.events.length, 0); assert.equal(s.records[0].status, 'completed');
});
test('logging, repeats, idempotent retries, history editing and recovery preserve separate current values', () => {
  let s = applyCommand(emptyState(), { op: 'log', work: work(), event, updateRating: true }, 'request:1');
  const retry = applyCommand(s, { op: 'log', work: work(), event, updateRating: true }, 'request:1');
  assert.deepEqual(retry, s); assert.equal(s.events[0].date, null);
  s = applyCommand(s, { op: 'log', work: work(), event: { ...event, id: 'event:2', rating: 2.5, date: '2026-10-09' }, updateRating: false }, 'request:2');
  assert.equal(s.events.length, 2); assert.equal(s.records[0].rating, 4);
  s = applyCommand(s, { op: 'event', event: { ...event, rating: 1.5 } }, 'request:3');
  assert.equal(s.records[0].rating, 4);
  s = applyCommand(s, { op: 'event-delete', id: event.id, restore: false }, 'request:4');
  assert.ok(s.events[0].deletedAt);
  s = applyCommand(s, { op: 'event-delete', id: event.id, restore: true }, 'request:5');
  assert.equal(s.events[0].deletedAt, null); assert.equal(s.records[0].rating, 4);
});
test('public projection shares only opted-in fields, counts and list metadata', () => {
  let s = save(emptyState(), work(), { notes: 'SECRET', hours: 80, episodes: 12, platform: 'SECRET' });
  s = save(s, work('manual:b', { title: 'Published film' }), { visibility: 'public', rating: 4, notes: 'SECRET', episodes: 10 });
  s = applyCommand(s, { op: 'log', work: work(), event, updateRating: false }, 'secret:log');
  let p = publishState(s); assert.equal(p.works.length, 1); assert.equal(p.events.length, 0); assert.equal(p.applied.length, 0);
  assert.ok(!JSON.stringify(p).includes('SECRET')); assert.equal(p.records[0].episodes, 0);
  s = applyCommand(s, { op: 'list', list: { id: 'list:private', name: 'Private', description: 'SECRET', visibility: 'private', workIds: ['manual:a'] } }, 'list:private');
  p = publishState(s); assert.equal(p.lists.length, 0); assert.ok(!JSON.stringify(p).includes('SECRET'));
  s = applyCommand(s, { op: 'log', work: work(), event: { ...event, id: 'event:public', visibility: 'public', review: 'Public review' }, updateRating: false }, 'public:log');
  s.events.at(-1)!.source = { provider: 'trakt', account: 'a'.repeat(64), eventId: '123', watchedAt: '2026-10-09T00:00:00.000Z' };
  p = publishState(s); assert.equal(p.events.length, 1); assert.equal(p.events[0].review, 'Public review');
  assert.ok(!JSON.stringify(p).includes('a'.repeat(64)));
  s = applyCommand(s, { op: 'list', list: { id: 'list:1', name: 'Shared', description: '', visibility: 'public', workIds: ['manual:a'] } }, 'list:write');
  p = publishState(s); assert.equal(p.works.length, 2); assert.equal(p.records.length, 1); assert.equal(p.events.length, 1);
  assert.equal(browse(p, {}).total, 1); assert.equal(browse(p, { list: 'list:1' }).total, 1);
});
test('combined filters, category-scoped genres, zero matches and null-last stable ordering', () => {
  let s = save(emptyState(), work('a', { title: 'A', year: null }), { rating: null });
  s = save(s, work('b', { title: 'B', year: 2024 }), { rating: 4 });
  s = save(s, work('c', { title: 'C', genres: ['Comedy'], year: 2023 }), { rating: 2 });
  s = save(s, work('d', { title: 'D', type: 'anime', year: 2000 }), { rating: 4.5 });
  assert.deepEqual(browse(s, { type: 'movies', sort: 'highest' }).works.map(w => w.id), ['b', 'c', 'a']);
  assert.deepEqual(browse(s, { type: 'movies', sort: 'lowest' }).works.map(w => w.id), ['c', 'b', 'a']);
  assert.deepEqual(browse(s, { type: 'movies', sort: 'oldest' }).works.map(w => w.id), ['c', 'b', 'a']);
  const r = browse(s, { type: 'movies', genre: 'Drama', rating: '4', year: '2024', q: 'B' });
  assert.equal(r.total, 1); assert.deepEqual(r.genres, [['Comedy', 1], ['Drama', 2]]);
  assert.equal(browse(s, { type: 'games', genre: 'Drama' }).total, 0);
});
test('backup restore roundtrip includes progress, list order and recoverable removals without secrets', () => {
  let s = save(emptyState(), work('a', { type: 'games' }), { hours: 40.5, platform: 'PC', rating: 4.5 });
  s = save(s, work('b', { type: 'anime' }), { episodes: 12, season: 2, status: 'paused' });
  s = applyCommand(s, { op: 'list', list: { id: 'list:1', name: 'To share', description: '', visibility: 'private', workIds: ['b', 'a'] } }, 'list:1');
  s = applyCommand(s, { op: 'remove', workId: 'a', restore: false }, 'remove:1');
  const backup = backupSchema.parse(JSON.parse(JSON.stringify(exportBackup(s))));
  const restored = applyCommand(emptyState(), { op: 'restore', state: backup.state }, 'restore:1');
  assert.deepEqual(restored.records, s.records); assert.deepEqual(restored.lists, s.lists); assert.deepEqual(restored.works, s.works);
  assert.throws(() => backupSchema.parse({ ...backup, version: 3 }));
  assert.throws(() => backupSchema.parse({ ...backup, state: { ...backup.state, lists: [{ ...s.lists[0], workIds: ['unknown'] }] } }));
});
test('episode ranges, season changes and direct corrections do not imply series completion', () => {
  const w = work('series', { type: 'tv', episodes: null });
  let s = applyCommand(emptyState(), { op: 'log', work: w, event: { ...event, workId: w.id, kind: 'episodes', episodeFrom: 2, episodeTo: 4, season: 2 }, updateRating: false }, 'episodes:1');
  assert.equal(s.records[0].episodes, 4); assert.equal(s.records[0].season, 2); assert.equal(s.records[0].status, 'active');
  s = applyCommand(s, { op: 'edit', workId: w.id, patch: { episodes: 3 } }, 'undo:1');
  assert.equal(s.events.length, 1); assert.equal(s.records[0].episodes, 3);
  assert.throws(() => applyCommand(s, { op: 'log', work: w, event: { ...event, id: 'bad', workId: w.id, kind: 'episodes', episodeFrom: 5, episodeTo: 3 }, updateRating: false }, 'bad'));
});
test('CSV escapes formulas and quotes, and invalid dates/ratings do not save', () => {
  const s = save(emptyState(), work('formula', { title: '=HYPERLINK("url")' }));
  assert.ok(csv(s).includes("'=")); assert.ok(csv(s).includes('""url""'));
  assert.throws(() => save(s, work(), { rating: 4.2 }));
  assert.throws(() => applyCommand(s, { op: 'log', work: work(), event: { ...event, date: '2026-02-30' }, updateRating: true }, 'bad-date'));
});
test('1,000-record browsing paginates consistently, preserves scope and avoids rendering the entire library', () => {
  const s = emptyState(), now = new Date().toISOString();
  for (let i = 0; i < 1000; i++) { s.works.push(work(`movie:${i}`, { title: `Movie ${String(i).padStart(4, '0')}`, genres: [i % 2 ? 'Comedy' : 'Drama'] })); s.records.push({ workId: `movie:${i}`, status: 'completed', rating: i % 10 / 2 || null, visibility: 'private', favorite: null, notes: '', episodes: 0, season: 1, platform: '', hours: null, addedAt: now, updatedAt: now, deletedAt: null }); }
  const start = performance.now(), first = browse(s, { sort: 'title', genre: 'Drama' }), second = browse(s, { sort: 'title', genre: 'Drama', page: '2' });
  assert.equal(first.total, 500); assert.equal(first.works.length, 48); assert.equal(second.works.length, 48);
  assert.equal(new Set([...first.works, ...second.works].map(w => w.id)).size, 96);
  assert.ok(performance.now() - start < 1500);
});

test('public overview preserves owner order without publishing private activity or list-only records', () => {
  let state = emptyState();
  for (const suffix of ['older', 'newer', 'private', 'removed']) {
    const title = work(`manual:${suffix}`);
    state = save(state, title, { status: 'completed', visibility: suffix === 'private' ? 'private' : 'public' });
    state = applyCommand(state, {
      op: 'log', work: title, updateRating: false,
      event: { ...event, id: `event:${suffix}`, workId: title.id, date: suffix === 'newer' ? '2025-03-01' : '2025-02-01' },
    }, `log-${suffix}`);
  }
  state.records.find(record => record.workId === 'manual:removed')!.deletedAt = '2025-04-01T00:00:00.000Z';
  state.lists.push({ id: 'list:shared', name: 'Shared list', description: '', visibility: 'public', workIds: ['manual:private', 'manual:removed'], updatedAt: '2025-04-01T00:00:00.000Z', deletedAt: null });
  state.records.find(record => record.workId === 'manual:older')!.updatedAt = '2025-04-01T00:00:00.000Z';
  state.records.find(record => record.workId === 'manual:newer')!.updatedAt = '2025-03-01T00:00:00.000Z';
  const expected = ['manual:newer', 'manual:older'];
  const published = publishState(state);
  assert.deepEqual(published.events, []);
  assert.deepEqual(overviewPicks(published, 'movies').records.map(record => record.workId), expected);
  assert.deepEqual(published.overview?.movies.workIds, expected);
  assert.deepEqual(backupSchema.parse(exportBackup(published)).state.overview, published.overview);

  const legacy = { ...published, overview: undefined };
  assert.deepEqual(overviewPicks(legacy, 'movies').records.map(record => record.workId), [...expected].reverse());
  assert.deepEqual(overviewPicks(publishState(emptyState()), 'movies').records, []);
});

test('Steam edits preserve progress and private finishes are idempotent on shared games', () => {
  const game = work('manual:a', { type: 'games' });
  const initial = save(emptyState(), game, { status: 'active', visibility: 'public', hours: 12, favorite: 1, rating: 3 });
  const edit = (patch: object) => applyCommand(initial, { op: 'edit', workId: game.id, patch }, 'edit');
  for (const patch of [{ rating: 4.5 }, { rating: null }, { notes: 'Return north' }, { notes: 'Return north', rating: 4.5 }]) {
    const state = edit(patch);
    assert.deepEqual(state.records[0], { ...initial.records[0], ...patch, updatedAt: state.records[0].updatedAt });
    assert.equal(state.events.length, 0);
  }
  for (const rating of [0, 4.25, 5.5]) assert.throws(() => edit({ rating }));
  assert.throws(() => edit({ notes: 'x'.repeat(20001) }));
  const command = { op: 'log', work: game, updateRating: false, event: { ...event, kind: 'completion' } };
  const state = applyCommand(edit({ notes: 'Return north' }), command, 'finish');
  assert.equal(state.records[0].rating, 3);
  assert.equal(applyCommand(initial, { ...command, updateRating: true }, 'rated').records[0].rating, 4);
  assert.equal(publishState(state).records[0].status, 'completed');
  assert.doesNotMatch(JSON.stringify(publishState(state)), /Return north|Private review/);
  assert.equal(applyCommand(state, command, 'finish').events.length, 1);
  assert.throws(() => applyCommand(state, command, 'again'));
});

test('deleted lists and events require private restore and deliberate republication', () => {
  const list = { id: 'list:a', name: 'Picks', description: '', visibility: 'public', workIds: [event.workId] };
  const published = { ...event, visibility: 'public' };
  let state = applyCommand(emptyState(), { op: 'log', work: work(), event: published, updateRating: false }, 'a');
  state = applyCommand(state, { op: 'list', list }, 'b');
  const toggle = (restore: boolean) => {
    state = applyCommand(state, { op: 'list-delete', id: list.id, restore }, crypto.randomUUID());
    state = applyCommand(state, { op: 'event-delete', id: event.id, restore }, crypto.randomUUID());
  };
  toggle(false);
  assert.throws(() => applyCommand(state, { op: 'list', list }, 'bypass'), /Restore/);
  toggle(true);
  assert.deepEqual(publishState(state).works, []);
  assert.equal(state.events[0].visibility, 'private');
  assert.equal(state.lists[0].visibility, 'private');
  state = applyCommand(state, { op: 'list', list }, 'c');
  state = applyCommand(state, { op: 'event', event: published }, 'd');
  toggle(true);
  assert.equal(publishState(state).lists.length, 1);
  assert.equal(publishState(state).events.length, 1);
});

test('diary-only logging preserves metadata, rating and overview order across edits and backups', () => {
  const patch = { status: 'completed', visibility: 'public', rating: 3 };
  let state = save(save(emptyState(), work(), patch), work('manual:b'), patch);
  state.records[0].updatedAt = '2020-01-01T00:00:00.000Z';
  const before = publishState(state);
  const cmd = { op: 'log', work: work(undefined, { title: 'Changed' }), event: { ...event, date: '2025-01-01' },
    collectionEffect: 'unchanged', updateRating: false };
  state = applyCommand(state, cmd, 'one');
  state = applyCommand(state, cmd, 'one');
  assert.equal(state.events.length, 1);
  assert.deepEqual(publishState(state), before);
  const backup = exportBackup(state);
  assert.equal(backup.version, 2);
  state = applyCommand(emptyState(), { op: 'restore', state: backupSchema.parse(backup).state }, 'restore');
  state = applyCommand(state, { op: 'event', event: { ...event, date: '2025-02-01' } }, 'edit');
  assert.deepEqual(publishState(state), before);
  state = applyCommand(state, { op: 'event', event: { ...event, visibility: 'public' } }, 'share');
  assert.equal('diaryOnly' in publishState(state).events[0], false);
  assert.throws(() => applyCommand(emptyState(), cmd, 'missing'));
  assert.throws(() => applyCommand(state, { ...cmd, event: { ...event, id: 'event:other' }, updateRating: true }, 'conflict'));
});

test('completed comics share stable order tokens and older overview backups remain readable', () => {
  const comic = work('manual:c', { type: 'comics' });
  const s = save(emptyState(), comic, { status: 'completed', visibility: 'public' });
  const pub = publishState(s);
  assert.deepEqual(pub.overview?.comics.workIds, [comic.id]);
  assert.equal(pub.overview?.comics.label, 'Recently watched / finished');
  const { comics, ...older } = pub.overview!;
  assert.ok(comics);
  for (const format of ['aziz-library', 'media-library']) {
    const backup = { ...exportBackup(pub), version: 1, format, state: { ...pub, overview: older } };
    assert.deepEqual(backupSchema.parse(backup).state.overview?.comics.workIds, []);
  }
  s.records[0].favorite = 1;
  assert.equal(publishState(s).overview?.comics.label, 'Favorites');
  s.records[0].visibility = 'private';
  assert.deepEqual(publishState(s).overview?.comics.workIds, []);
  s.records[0].deletedAt = new Date().toISOString();
  assert.deepEqual(publishState(s).overview?.comics.workIds, []);
});

test('backup review checks file, expanded and compressed byte limits before replacing data', async () => {
  assert.equal(maxBackupFileBytes, 64_000_000);
  assert.equal(maxRestoreBytes, 32_000_000);
  assert.equal(maxUploadBytes, 6_000_000);
  const state = save(emptyState(), work(), { visibility: 'public' });
  const text = async () => JSON.stringify(exportBackup(state));
  const accepted = await reviewBackup({ size: maxBackupFileBytes, text });
  assert.deepEqual(sharingCounts(accepted), { published: 1, privateCount: 0 });
  assert.deepEqual(publishState(restoredLibrary(accepted, false)).records, []);
  assert.equal(publishState(restoredLibrary(accepted, true)).records.length, 1);
  await assert.rejects(reviewBackup({ size: maxBackupFileBytes + 1, text }), /64 MB/);
  await assert.rejects(reviewBackup({ size: 1, text: async () => '{' }));
  await assert.rejects(encodeRestore('x'.repeat(maxRestoreBytes + 1)), /32 MB/);
  const atLimit = await encodeRestore('x'.repeat(maxRestoreBytes));
  assert.equal(atLimit.type, 'application/gzip');
  await assert.rejects(encodeRestore(randomBytes(maxUploadBytes + 100_000).toString('base64')), /6 MB/);
});

test('media definitions cover every editable status and reject unknown categories', async () => {
  const { mediaByType, mediaType, statusesFor, statusFilterOptions, collectionStatus, statuses, addActions } = await import('../lib/library/media.ts');
  assert.deepEqual(types, ['movies', 'tv', 'anime', 'games', 'comics', 'books', 'music']);
  assert.deepEqual(Object.keys(mediaByType), types);
  assert.deepEqual(types.map(t => mediaByType[t].group), ['Watch','Watch','Watch','Play','Read','Read','Listen']);
  assert.deepEqual(types.map(t => mediaByType[t].continueAction.label), ['Log a watch','Mark Watched','Mark Watched','Log finish','Mark Read','Log a read','Log a listen']);
  assert.deepEqual(types.map(t => mediaByType[t].eventKind), ['watch','watch','watch','completion','completion','completion','listen']);
  assert.deepEqual(types.map(t => mediaByType[t].cover.width), [200,200,200,264,200,200,300]);
  assert.deepEqual(types.map(t => mediaByType[t].diaryVerb), ['Watched','Watched','Watched','Finished','Read','Read','Listened']);
  assert.deepEqual(types.map(t => mediaByType[t].cover.height), [300,300,300,352,300,300,300]);
  for (const type of types) {
    assert.deepEqual(statusesFor(type).map(([status]) => status), statuses);
    assert.deepEqual(new Map(statusFilterOptions(type)), new Map(statusesFor(type)));
    assert.deepEqual(addActions(type).map(([key]) => key), ['backlog','wishlist','active','completed','log']);
    assert.equal(mediaType(type), type);
    assert.equal(collectionStatus({ type }, true), type==='music' ? 'all' : 'completed');
    assert.equal(collectionStatus({ type }, false), 'all');
    assert.equal(collectionStatus({ type, list: 'list:1' }, true), 'all');
    assert.equal(collectionStatus({ type, status: 'dropped' }, false), 'dropped');
  }
  for (const key of ['constructor', '__proto__', 'unknown-medium', 'all']) {
    assert.equal(mediaType(key), undefined);
    assert.deepEqual(statusFilterOptions(key), statusFilterOptions());
  }
});

test('public allowlists exclude new private properties on every entity, including list-only metadata', () => {
  let s = save(emptyState(), work(), { visibility: 'public', favorite: 1, notes: 'SECRET' });
  s = save(s, work('manual:b'), { visibility: 'private' });
  s = applyCommand(s, { op: 'log', work: work(), event: { ...event, visibility: 'public', review: 'Shared' }, updateRating: false }, 'log');
  s = applyCommand(s, { op: 'list', list: { id: 'list:1', name: 'Picks', description: '', visibility: 'public', workIds: ['manual:b'] } }, 'list');
  for (const entity of [s, ...s.works, ...s.records, ...s.events, ...s.lists]) Object.assign(entity, { futureField: 'SECRET' });
  const p = publishState(s);
  assert.ok(!JSON.stringify(p).includes('SECRET'));
  assert.equal(p.works.length, 2);
  assert.equal(p.records.length, 1);
  assert.equal(p.records[0].favorite, 1);
  assert.equal(p.records[0].addedAt, s.records[0].addedAt);
  assert.equal(p.events[0].review, 'Shared');
  assert.equal(p.lists[0].updatedAt, s.lists[0].updatedAt);
  assert.deepEqual(Object.keys(p.works[1]).sort(), Object.keys(work()).sort());
  assert.deepEqual(Object.keys(p.records[0]).sort(), ['addedAt','deletedAt','episodes','favorite','hours','notes','platform','rating','season','status','updatedAt','visibility','workId']);
  assert.deepEqual(Object.keys(p.events[0]).sort(), [...Object.keys(event), 'updatedAt', 'createdAt', 'deletedAt'].sort());
  assert.deepEqual(Object.keys(p.lists[0]).sort(), ['deletedAt','description','id','name','updatedAt','visibility','workIds']);
  p.lists[0].workIds.length = 0;
  assert.equal(s.lists[0].workIds.length, 1);
});

test('a v2 overview from before a category was registered stays readable', () => {
  const backup = exportBackup(publishState(emptyState()));
  const { comics, ...older } = backup.state.overview!;
  assert.ok(comics);
  const old = { ...backup, state: { ...backup.state, overview: older } };
  assert.deepEqual(backupSchema.parse(old).state.overview?.comics.workIds, []);
  assert.throws(() => backupSchema.parse({ ...backup, state: { ...backup.state, overview: { ...older, bogus: comics } } }));
});

test('private preferences never publish and a reviewed profile requires explicit restoration', () => {
  const state = { ...emptyState(), preferences: { visibleTypes: ['games' as const] }, publishedProfile: { name: 'Casey', bio: 'Reader' } };
  const backup = exportBackup(state);
  const decoded = backupSchema.parse(backup).state;
  assert.deepEqual(sharingCounts(decoded), { published: 1, privateCount: 0 });
  const hidden = restoredLibrary(decoded, false);
  assert.deepEqual(hidden.preferences, state.preferences);
  assert.equal(publishState(hidden).publishedProfile, undefined);
  Object.assign(decoded.publishedProfile!, { secret: 'hidden' });
  const shared = publishState(restoredLibrary(decoded, true));
  assert.deepEqual(shared.publishedProfile, state.publishedProfile);
  assert.equal('preferences' in shared, false);
  assert.throws(() => backupSchema.parse({ ...backup, version: 1 }));
  assert.throws(() => backupSchema.parse({ ...backup, state: { ...state, preferences: { visibleTypes: ['tv','tv'] } } }));
});

test('provider IDs are scoped to adapters, bounded and verified before returning a match', async () => {
  const { defineCatalog, numericCatalogId } = await import('../lib/library/catalog-adapters.ts');
  const title = (id: string) => work('fixture:' + id, { providerId: id });
  let calls = 0;
  const fixture = {
    type: 'movies' as const, provider: 'manual' as const, prefix: 'fixture:',
    accepts: (id: string) => /^item_[A-Z0-9]+$/.test(id),
    available: () => true,
    search: async () => [title('item_A'), title('item_A'), ...Array.from({ length: 30 }, (_, i) => title('item_' + i))],
    details: async (id: string) => { calls++; return title(id); },
  };
  const catalog = defineCatalog(fixture);
  const results = await catalog.search('item');
  assert.equal(results.length, 20);
  assert.equal(new Set(results.map(w => w.id)).size, 20);
  assert.deepEqual(await catalog.details('item_A'), results[0]);
  for (const id of ['7','item_A/B','item_A?b','item_A;','item_' + 'A'.repeat(100)]) await assert.rejects(catalog.details(id));
  assert.equal(calls, 1);
  assert.equal(numericCatalogId('123456789012'), true);
  for (const id of ['', '1234567890123', 'item_A', '4;5', '1e7', '1/2']) assert.equal(numericCatalogId(id), false);
  const invalid: Partial<Work>[] = [{}, { id: 'other' }, { type: 'games' }, { provider: 'tmdb' }, { title: 'x'.repeat(501) }];
  for (const bad of invalid) {
    const wrong = defineCatalog({ ...fixture, details: async () => ({ ...title('item_B'), ...bad }) });
    await assert.rejects(wrong.details(Object.keys(bad).length ? 'item_B' : 'item_A'));
  }
  await assert.rejects(defineCatalog({ ...fixture, search: async () => [work()] }).search('query'));
  await assert.rejects(defineCatalog({ ...fixture, details: async () => { throw new DOMException('timeout', 'TimeoutError'); } }).details('item_A'), { name: 'TimeoutError' });
  assert.equal(save(emptyState()).records[0].visibility, 'private');
});

test('workspace visibility and ordered sections are private and do not affect a saved game', () => {
  const game = work('manual:game', { type: 'games' });
  const base = save(emptyState(), game, { visibility: 'public', status: 'backlog' });
  const hidden = applyCommand(base, { op: 'workspace', visibleTypes: [], sections: ['activity','continue'] }, 'hide');
  assert.deepEqual(hidden.records, base.records);
  assert.deepEqual(publishState(hidden), publishState(base));
  assert.deepEqual(plannedTitles(hidden, types), []);
  assert.deepEqual(backupSchema.parse(exportBackup(hidden)).state.preferences, hidden.preferences);
  assert.throws(() => applyCommand(hidden, { op: 'workspace', visibleTypes: ['games'], sections: ['diary','diary'] }, 'bad'));
});

test('layout preferences round trip privately and require explicit profile publication', () => {
  const options = { op: 'workspace', visibleTypes: ['movies'], sections: ['shelves'] };
  const mine = applyCommand(emptyState(), { ...options, layout: 'journal', accent: 'sage' }, 'workspace');
  assert.equal(backupSchema.parse(exportBackup(mine)).state.preferences?.layout, 'journal');
  const profile = { name: 'Mira', bio: '', layout: 'spotlight', accent: 'lilac' };
  const published = applyCommand(mine, { op: 'profile-publish', profile }, 'publish');
  const draft = applyCommand(published, { op: 'profile-draft', profile: { ...profile, layout: 'bookshelf', accent: 'monochrome' } }, 'draft');
  assert.deepEqual(publishState(draft).publishedProfile, profile);
  assert.equal(publishState(draft).preferences, undefined);
  assert.equal(draft.preferences?.layout, 'journal');
  assert.equal(draft.preferences?.accent, 'sage');
  assert.throws(() => applyCommand(mine, { ...options, layout: 'other' }, 'bad'));
  assert.throws(() => applyCommand(mine, { op: 'profile-publish', profile: { ...profile, layout: 'other' } }, 'bad'));
});

test('only explicit publication changes the profile and drafts stay private', () => {
  const profile = { name: '梁 Mira', bio: 'Public intro', accent: 'jade', avatar: 'moon' };
  const draft = applyCommand(emptyState(), { op: 'profile-draft', profile }, 'draft');
  assert.equal(publishState(draft).publishedProfile, undefined);
  const shared = applyCommand(draft, { op: 'profile-publish', profile }, 'share');
  const edited = applyCommand(shared, { op: 'profile-draft', profile: { ...profile, bio: 'PRIVATE' } }, 'edit');
  assert.deepEqual(publishState(edited).publishedProfile, profile);
  assert.ok(!JSON.stringify(publishState(edited)).includes('PRIVATE'));
  assert.throws(() => applyCommand(shared, { op: 'profile-publish', profile: { ...profile, accent: '#000' } }, 'bad'));
  assert.throws(() => applyCommand(shared, { op: 'profile-publish', profile: { ...profile, avatar: 'https://example.org' } }, 'bad'));
  const removed = applyCommand(edited, { op: 'profile-unpublish' }, 'unpublish');
  assert.equal(publishState(removed).publishedProfile, undefined);
  assert.equal(removed.preferences?.draft?.bio, 'PRIVATE');
});

test('featured picks are ordered, explicitly shared and permanently pruned on revocation', () => {
  let s = save(emptyState(), work(), { visibility: 'public', status: 'active', notes: 'HIDDEN' });
  s = save(s, work('manual:b', { type: 'games' }), { visibility: 'public' });
  s = save(s, work('manual:c'), { visibility: 'private' });
  const list = { id: 'list:1', name: 'My picks', description: '', visibility: 'public', workIds: ['manual:a','manual:b','manual:c'] };
  s = applyCommand(s, { op: 'list', list }, 'list');
  s = applyCommand(s, { op: 'profile-publish', profile: { name: 'Casey', bio: '' } }, 'profile');
  const featured = { listId: list.id, caption: 'A quiet evening', workIds: ['manual:b','manual:a'] };
  const pin = { op: 'shelves', featured, rightNow: ['manual:a'] };
  assert.throws(() => applyCommand(s, { ...pin, rightNow: ['manual:b'] }, 'inactive'));
  assert.throws(() => applyCommand(s, { ...pin, featured: { ...featured, workIds: ['manual:c'] } }, 'private'));
  s = applyCommand(s, pin, 'pin');
  assert.deepEqual(publishState(s).publishedProfile?.featured, featured);
  assert.ok(!JSON.stringify(publishState(s)).includes('HIDDEN'));
  s = applyCommand(s, { op: 'edit', workId: 'manual:a', patch: { visibility: 'private' } }, 'revoke');
  s = applyCommand(s, { op: 'edit', workId: 'manual:a', patch: { visibility: 'public' } }, 'again');
  assert.deepEqual(s.publishedProfile?.featured?.workIds, ['manual:b']);
  assert.equal(s.publishedProfile?.rightNow, undefined);
  s = applyCommand(s, { op: 'list', list: { ...list, workIds: ['manual:a'] } }, 'prune');
  assert.equal(s.publishedProfile?.featured, undefined);
});

test('MusicBrainz respects entity identities, cooldown and disconnect without fetching art',async()=>{
  const {createMusicCatalog,musicMatches}=await import('../lib/library/catalog-music.ts');
  const id='11111111-1111-4111-8111-111111111111';
  const row={name:'Mira',title:'Waves',id,'artist-credit':[{artist:{name:'Mira'}}]};
  for(const entity of ['artist','release','release-group','recording'] as const){
    const found=musicMatches(entity,{[entity+'s']:[row,{...row,id:'123'}]});
    assert.equal(found.length,1);
    assert.deepEqual(found[0].link,{entity,id});
    assert.equal('poster' in found[0],false);
  }
  let contact='owner@example.test',calls=0;
  const client=createMusicCatalog(()=>contact,async()=>{calls++;return new Response(null,{status:429});});
  const query={entity:'recording' as const,q:'Waves'};
  await assert.rejects(client.search(query),/60 seconds/);
  await assert.rejects(client.search(query),/wait/);
  contact='';
  await assert.rejects(client.search(query),/disabled/);
  assert.equal(calls,1);
});

test('Music and Books stay separate, linked songs survive private restore without public references',()=>{
  const title='Salt Lines';
  const album=work('manual:album',{title,type:'music',music:{kind:'album',credits:['Río'],tracks:['Rain']}});
  const book=work('manual:book',{title,type:'books',format:'Print',book:{authors:['Río']}});
  const artist=work('manual:artist',{title:'Río',type:'music',music:{kind:'artist',credits:[]}});
  let state=save(save(save(emptyState(),book),artist,{favorite:1}),album,{ownedFormats:['CD','Digital']});
  assert.equal(duplicateCandidates(state).length,0);
  assert.deepEqual(plannedTitles(state,['music']).map(w=>w.id),[album.id]);
  assert.throws(()=>save(state,artist,{status:'completed'}));
  for(const name of ['first','second']){
    const other=work('manual:'+name,{title:'Rain',type:'music',music:{kind:'track',credits:['Río'],release:name}});
    state=save(state,other,{visibility:'public',...(name==='first' && {albumId:album.id})});
  }
  assert.equal(browse(state,{type:'music',q:'rio',musicKind:'track'}).total,2);
  assert.equal(browse(state,{type:'music',q:'second'}).total,1);
  const pub=publishState(state);
  assert.equal(pub.works.length,2);
  assert.doesNotMatch(JSON.stringify(pub),/manual:album|manual:artist|ownedFormats|albumId/);
  const restored=restoredLibrary(backupSchema.parse(exportBackup(state)).state,false);
  assert.deepEqual(restored.records[2].ownedFormats,['CD','Digital']);
  assert.equal(restored.records[3].albumId,album.id);
  assert.equal(publishState(restored).works.length,0);
});

test('Private listen imports never revive entries or put provider identity in published events',async()=>{
  const {reviewListens,historyFile}=await import('../lib/library/listening-import.ts');
  const song=work('manual:song',{title:'Rain',type:'music',music:{kind:'track',credits:['Mira']}});
  const play={id:'external-id',date:'2025-05-01',playedAt:'2025-05-02T01:00:00Z',title:'Rain',artist:'Mira',kind:'track'} as const;
  const file={complete:true as const,source:'private-player',plays:[play,play]};
  const window={from:play.date,to:play.date};
  const original=save(emptyState(),song,{visibility:'public'});
  assert.equal(reviewListens(original,file,window).existing,1);
  assert.equal(historyFile.safeParse({...file,complete:false}).success,false);
  assert.throws(()=>reviewListens(original,{...file,plays:[play,{...play,title:'Conflicting'}]},window));
  assert.throws(()=>reviewListens(original,file,{...window,to:'2025-07-31'}));
  const eventId=crypto.randomUUID();
  const batch={op:'import-listens',source:file.source,window,entries:[{play,workId:song.id,eventId}]};
  const saved=applyCommand(original,batch,'first');
  assert.deepEqual(publishState(saved),publishState(original));
  const published=applyCommand(saved,{op:'event',event:{...event,id:eventId,workId:song.id,kind:'listen',visibility:'public'}},'edit');
  assert.doesNotMatch(JSON.stringify(publishState(published)),/private-player|external-id|playedAt|listenSource/);
  const removed=applyCommand(published,{op:'event-delete',id:eventId,restore:false},'remove');
  assert.equal(reviewListens(removed,file,window).rows.length,0);
  assert.equal(applyCommand(removed,batch,'retry').events.length,1);
  assert.throws(()=>applyCommand(applyCommand(original,{op:'remove',workId:song.id,restore:false},'remove'),batch,'again'));
});

test('Listening identity preserves symbols, punctuation and accented credits even when search matches',async()=>{
  const {reviewListens}=await import('../lib/library/listening-import.ts');
  const album=work('manual:plus',{title:'+',type:'music',music:{kind:'album',credits:['Río!']}});
  const state=save(emptyState(),album,{});
  const play={id:'p1',kind:'album',title:'=',artist:'Río!',date:'2025-05-01'} as const;
  const window={from:play.date,to:play.date};
  const file={source:'player',complete:true as const,plays:[play]};
  assert.equal(reviewListens(state,file,window).rows.length,0);
  assert.throws(()=>applyCommand(state,{op:'import-listens',source:file.source,window,
    entries:[{play,workId:album.id,eventId:crypto.randomUUID()}]},'wrong'));
  const both=save(state,{...album,id:'manual:equals',title:'='},{});
  assert.deepEqual(reviewListens(both,file,window).rows[0].options.map(w=>w.id),['manual:equals']);
  assert.equal(reviewListens(both,{...file,plays:[{...play,artist:'Rio'}]},window).rows.length,0);
});

import { parseQuickLink, similarWorks, stepFor } from '../lib/library/quick-add.ts';

test('Quick Add admits typed sources and supported links, and rejects ambiguous input', () => {
  const parse = (s:string) => parseQuickLink(new URLSearchParams(s));
  assert.deepEqual(parse('quickAdd=https://www.themoviedb.org/tv/31'),{type:'tv',provider:'tmdb',externalId:'31'});
  assert.equal(parse('quickAdd=mal&category=anime&externalId=13&episode=4')?.episode,4);
  for (const key of ['https://myanimelist.net.invalid/anime/3','http://myanimelist.net/anime/3',
    'https://name@myanimelist.net/anime/3','tmdb&category=games&externalId=1',
    'tmdb&category=movies&externalId=1&episode=2','mal&category=anime&externalId=1&externalId=2',
    'mal&category=anime&externalId=1&artwork=https://example.invalid/track']) assert.equal(parse('quickAdd='+key),null);
  assert.equal(similarWorks([work('one',{aliases:['North Wind']})],work('two',{title:'North wind',type:'anime'})).length,1);
});

test('Quick Add preserves ratings, sessions, playthroughs and private tags on restore and Undo',()=>{
  const w=work('manual:a',{type:'games'});
  const before=save(emptyState(),w,{hours:123,rating:3,notes:'Original',tags:['quiet'],edition:'Special',status:'active'});
  const command={op:'log',work:w,updateRating:false,event:{...event,kind:'session',minutes:40,playthrough:2,visibility:'public'}};
  const after=applyCommand(before,command,'session');
  assert.equal(after.records[0].hours,123);
  assert.equal(after.records[0].rating,3);
  assert.equal(after.records[0].status,'active');
  assert.equal(after.events[0].minutes,40);
  assert.equal(after.events[0].rating,4);
  assert.equal(applyCommand(after,command,'session'),after);
  assert.throws(()=>applyCommand(after,{...command,event:{...command.event,id:'bad',minutes:0}},'bad'));
  assert.equal(publishState(after).events[0].minutes,undefined);
  assert.equal(backupSchema.parse(exportBackup(after)).state.records[0].edition,'Special');
  const undo={op:'undo-entry',request:'session',workId:w.id,previous:before.records[0],eventId:event.id};
  assert.throws(()=>applyCommand(save(after,w,{}),undo,'stale'));
  const undone=applyCommand(after,undo,'undo');
  assert.deepEqual(undone.records,before.records);
  assert.ok(undone.events[0].deletedAt);
});

test('Next episode never finishes a series, and backfill never moves the cursor backwards',()=>{
  const w=work('manual:a',{type:'tv'});
  const before=save(emptyState(),w,{season:2,episodes:6,status:'active',visibility:'public',tags:['secret']});
  const next=stepFor(w,before.records[0],'2026-01-04','new')!;
  const after=applyCommand(before,next.command,'next');
  assert.equal(after.records[0].episodes,7);
  assert.equal(after.events[0].episodeFrom,7);
  assert.deepEqual(publishState(before),publishState(after));
  const older=applyCommand(after,{op:'log',work:w,updateRating:false,event:{...event,kind:'episodes',episodeFrom:1,episodeTo:4}},'backfill');
  assert.equal(older.records[0].episodes,7);
  assert.equal(older.records[0].status,'active');
  assert.equal(older.events.length,2);
});

test('Continue respects book units and keeps chapters and quotes private across Undo',()=>{
  for (const [format,unit,amount] of [['Print','pages',1],['Ebook','percent',1],['Audiobook','seconds',60]] as const) {
    const w=work('manual:book',{type:'books',book:{authors:['Jo West']},format});
    const initial=save(emptyState(),w,{status:'active',visibility:'public',chapter:4,edition:'mine',tags:['secret']});
    const before=applyCommand(initial,{op:'reading',workId:w.id,reading:{quotes:[{text:'kept',reference:'p1'}],position:null}},'quote');
    const onPage=applyCommand(before,stepFor(w,before.records[0],'2025-01-01','id')!.command,'advance');
    assert.deepEqual(onPage.records[0].reading?.position,{unit,value:amount});
    assert.deepEqual(onPage.records[0].reading?.quotes,before.records[0].reading?.quotes);
    const after=applyCommand(onPage,{op:'advance-chapter',chapter:9,workId:w.id},'chapter');
    assert.equal(after.records[0].chapter,9);
    assert.deepEqual(publishState(after),publishState(before));
    assert.doesNotMatch(JSON.stringify(publishState(after)),/secret|mine|kept|chapter/);
    assert.deepEqual(applyCommand(after,{op:'undo-entry',request:'chapter',workId:w.id,previous:onPage.records[0]},'undo').records,onPage.records);
  }
  const comic=work('manual:comic',{type:'comics'});
  const current=save(emptyState(),comic,{status:'active',chapter:8});
  assert.equal(applyCommand(current,stepFor(comic,current.records[0],'2025-01-01','id')!.command,'next').records[0].chapter,9);
});

test('Season and episode reviews keep independent historical ratings and do not complete an anime',()=>{
  const w=work('manual:a',{type:'anime',episodes:12});
  const anime=save(emptyState(),w,{status:'active',rating:4});
  const watched=applyCommand(anime,{op:'log',work:w,updateRating:false,event:{...event,kind:'episodes',episodeFrom:12,episodeTo:12,rating:2}},'last');
  assert.equal(stepFor(w,watched.records[0],'2025-01-01','id'),null);
  const season=applyCommand(watched,{op:'log',work:w,updateRating:true,event:{...event,id:'s1',kind:'season',rating:3.5}},'season');
  assert.deepEqual(season.events.map(e=>e.rating),[2,3.5]);
  assert.equal(season.records[0].rating,3.5);
  assert.equal(season.records[0].status,'active');
  assert.equal(season.records[0].episodes,12);
});
