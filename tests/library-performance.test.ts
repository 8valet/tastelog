import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import {matchesTitle,titleSearch} from '../lib/library/text.ts';

test('Search normalizes the visible snapshot once and ranks title prefixes stably',()=>{
  let reads=0;
  const works=Array.from({length:5000},(_,i)=>({
    get title(){reads++;return i%2?'The Orchard':'Orchard';},
    id:i,aliases:['Jardín'],music:{credits:['Moon Choir']}
  }));
  const search=titleSearch(works);
  assert.equal(reads,works.length);
  assert.deepEqual(search('orchard').slice(0,3).map(w=>w.id),[0,2,4]);
  for(const q of ['j','jar','jardin','jardin moon','moon choir']) assert.equal(search(q).length,works.length);
  assert.equal(reads,works.length);
  for(const q of ['','🎬','orchard unknown','jardín','choir']){
    assert.equal(search(q).length,works.filter(w=>matchesTitle(w,q)).length);
  }
});
import { steamSummary } from '../lib/library/steam.ts';
import { applyCommand, backupSchema, browse, emptyState, encodeRestore, exportBackup, stateSchema, type Work } from '../lib/library/model.ts';
import { projectPublicLibrary } from '../lib/library/projection.ts';

const now = '2026-11-01T00:00:00.000Z';
const work = (index: number): Work => ({
  id: `manual:${index}`, type: 'movies', title: `Film ${String(index).padStart(3, '0')}`,
  year: 2000 + index % 20, poster: '', genres: [index % 2 ? 'Comedy' : 'Drama'],
  episodes: null, seasons: null, summary: 'L'.repeat(2000),
  provider: 'manual', providerId: '', sourceUrl: 'https://example.com',
  aliases: [`Alias ${index}`],
});

test('public projection shrinks initial HTML input without changing filter, sort, counts or category statistics data', () => {
  const state = emptyState();
  for (let index = 0; index < 200; index++) {
    state.works.push(work(index));
    state.records.push({
      workId: `manual:${index}`, status: 'completed', rating: 4, visibility: 'public',
      favorite: null, notes: '', episodes: 0, season: 1, platform: '', hours: null,
      addedAt: now, updatedAt: now, deletedAt: null,
    });
  }
  const projected = projectPublicLibrary(state);
  assert.equal(projected.works.length, 200);
  assert.deepEqual(projected.records, state.records);
  assert.deepEqual(projected.events, state.events);
  const original = browse(state, { q: 'Alias 17', type: 'movies', sort: 'title' }, 24);
  const lightweight = browse(projected, { q: 'Alias 17', type: 'movies', sort: 'title' }, 24);
  assert.equal(lightweight.total, original.total);
  assert.deepEqual(lightweight.works.map(w => w.id), original.works.map(w => w.id));
  assert.deepEqual(lightweight.genres, original.genres);
  assert.deepEqual(lightweight.years, original.years);
  // Overview picks retain their complete detail data; ordinary items do not.
  assert.equal(projected.works[0].summary, state.works[0].summary);
  assert.equal(projected.works[199].summary, '');
  assert.ok(JSON.stringify(projected).length < JSON.stringify(state).length / 2);
  assert.equal(state.works[199].summary.length, 2000); // pure, no mutation
});

test('public pages retain exact 24-item server-side pagination and sorting across a large collection', () => {
  const state = emptyState();
  for (let index = 0; index < 101; index++) {
    state.works.push(work(index));
    state.records.push({
      workId: `manual:${index}`, status: 'completed', rating: null, visibility: 'public',
      favorite: null, notes: '', episodes: 0, season: 1, platform: '', hours: null,
      addedAt: now, updatedAt: now, deletedAt: null,
    });
  }
  const p1 = browse(state, { sort: 'title', status: 'completed' }, 24);
  const p2 = browse(state, { sort: 'title', status: 'completed', page: '2' }, 24);
  assert.equal(p1.total, 101);
  assert.equal(p1.pages, 5);
  assert.equal(p1.works.length, 24);
  assert.equal(p2.works.length, 24);
  assert.equal(new Set([...p1.works, ...p2.works].map(w => w.id)).size, 48);
});

test('a mixed library at every count limit round-trips with stable IDs and rejects overflow', async () => {
  const state = emptyState();
  const cycle = ['movies','tv','anime','games','comics','books','tv','anime','games','comics'] as const;
  for (let i = 0; i < 5000; i++) {
    const type = cycle[i % cycle.length];
    const w = { ...work(i), type, ...(type==='books' && {format:'Print', book:{authors:['Lee']}}) };
    state.works.push(w);
    state.records.push({
      workId: w.id, status: 'completed', rating: 4, visibility: 'private', favorite: null,
      notes: 'private', episodes: 0, season: 1, platform: '', hours: null,
      addedAt: now, updatedAt: now, deletedAt: null,
    });
  }
  for (let i = 0; i < 20000; i++) state.events.push({
    id: 'event:' + i, workId: state.works[i % 5000].id, date: state.works[i % 5000].book?'2026-01-01':null, rating: null, review: 'Diary',
    spoiler: false, visibility: 'private', kind: 'completion', episodeFrom: null, episodeTo: null,
    season: 1, createdAt: now, updatedAt: now, deletedAt: null,
  });
  for (let i = 0; i < 1000; i++) state.lists.push({
    id: 'list:' + i, name: 'List', description: '', visibility: 'private',
    workIds: [state.works[i].id], updatedAt: now, deletedAt: null,
  });
  const exported = JSON.stringify(exportBackup(state));
  const decoded = backupSchema.parse(JSON.parse(exported)).state;
  const restore = JSON.stringify({ revision: 1, requestId: 'restore', command: { op: 'restore', state: decoded } });
  const upload = await encodeRestore(restore);
  assert.equal(upload.type, 'application/gzip');
  assert.equal(JSON.stringify(decoded), JSON.stringify(stateSchema.parse(state)));
  console.log('Synthetic capacity in bytes', { document: Buffer.byteLength(JSON.stringify(state)),
    export: Buffer.byteLength(exported), compressedExport: gzipSync(exported).length,
    restore: Buffer.byteLength(restore), upload: upload.size });
  const summary = steamSummary(decoded);
  assert.equal(summary.works.length, 1000);
  assert.equal(summary.records.length, 1000);
  assert.ok(summary.works.every(w => w.type === 'games'));
  assert.ok(summary.records.every(r => !('notes' in r)));
  assert.throws(() => applyCommand(state, { op: 'save', work: work(5000), patch: {} }, 'overflow'));
  assert.equal(state.records.length, 5000);
  for (const key of ['works','records','events','lists'] as const) {
    const overflow = { ...state, [key]: [...state[key], state[key][0]] };
    const result = stateSchema.safeParse(overflow);
    assert.ok(result.error?.issues.some(issue => issue.code === 'too_big' && issue.path[0] === key));
  }
});

test('Listening preflight rejects oversized snapshots, excessive batches and exhausted capacity atomically',()=>{
  const song:Work={...work(0),type:'music',music:{kind:'track',credits:['Mira']}};
  const state=applyCommand(emptyState(),{op:'save',work:song,patch:{}},'start');
  const play={id:'one',kind:'track',title:song.title,artist:'Mira',date:'2025-05-03'};
  const batch={op:'import-listens',source:'player',window:{from:play.date,to:play.date},
    entries:[{workId:song.id,play,eventId:crypto.randomUUID()}]};
  assert.throws(()=>applyCommand(state,{...batch,entries:Array(26).fill(batch.entries[0])},'bulk'));
  for(let i=1;i<3100;i++) state.works.push(work(i));
  assert.throws(()=>applyCommand(state,batch,'sized'),/restore size/);
  state.works=[song];
  const first=applyCommand(state,batch,'ok').events[0];
  state.events=Array.from({length:20000},(_,i)=>({...first,id:'listen:'+i,listenSource:undefined}));
  assert.throws(()=>applyCommand(state,batch,'full'),/cannot hold/);
  assert.equal(state.events.length,20000);
});
