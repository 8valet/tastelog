import { z } from 'zod';
import type { LibraryState, Work } from './model.ts';
import { searchKey } from './text.ts';

// Only send fields used for title resolution and the Steam status row.
export function steamSummary(state: LibraryState) {
  const works = state.works.filter(w => w.type === 'games').map(({ id, type, title, aliases }) => ({ id, type, title, aliases }));
  const games = new Set(works.map(w => w.id));
  const records = state.records.filter(r => games.has(r.workId)).map(({ workId, status, rating, visibility, deletedAt, notes }) =>
    ({ workId, status, rating, visibility, deletedAt, hasNotes: notes.length > 0 }));
  return { works, records };
}

const appId = z.number().int().positive().max(4294967295);
const pair = z.object({ appId, workId: z.string().regex(/^igdb:game:[1-9]\d{0,11}$/) }).strict();
export const wishlistInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('preview'), appIds: z.array(appId).min(1).max(25) }).strict(),
  z.object({ action: z.literal('apply'), items: z.array(pair).min(1).max(25),
    requestId: z.string().regex(/^[a-zA-Z0-9:_-]{1,160}$/), revision: z.number().int().nonnegative() }).strict(),
]).refine(input => {
  const ids = input.action === 'preview' ? input.appIds : input.items.map(item => item.appId);
  return new Set(ids).size === ids.length;
}, 'Duplicate Steam AppID.');

export type SteamQuery = (endpoint: 'external_game_sources' | 'external_games' | 'games', query: string) => Promise<unknown>;
export type SteamMatch = { appId: number; work?: Work; reason?: string; missing?: boolean; skipped?: boolean };
type Decision = { appId: number; workId?: string; title?: string; outcome: 'new' | 'tracked' | 'review' | 'skipped'; reason: string };
const positive = z.number().int().positive();
const external = z.object({ uid: z.string(), external_game_source: positive, game: positive });
const detail = z.object({
  id: positive, name: z.string().optional(), game_type: z.object({ type: z.string() }).optional(),
  version_parent: positive.optional(), parent_game: positive.optional(),
}).passthrough();

export async function lookupSteam(ids: number[], query: SteamQuery, convert: (row: z.infer<typeof detail>) => Work): Promise<SteamMatch[]> {
  const sources = z.array(z.object({ id: positive, name: z.literal('Steam') })).length(1)
    .parse(await query('external_game_sources', 'fields name; where name = "Steam"; limit 2;'));
  const source = sources[0].id;
  const matches = new Map(ids.map(id => [id, new Set<number>()]));
  const uids = ids.map(id => JSON.stringify(String(appId.parse(id)))).join(',');
  // A truncated result could hide a second mapping. Fail closed on excessive pages.
  for (let offset = 0; ; offset += 100) {
    if (offset >= 500) throw Error('Incomplete provider results.');
    const rows = z.array(external).max(100).parse(await query('external_games',
      'fields external_game_source,uid,game; where external_game_source = '+source+' & uid = ('+uids+'); sort id asc; limit 100; offset '+offset+';'));
    for (const row of rows) if (row.external_game_source === source && String(Number(row.uid)) === row.uid)
      matches.get(Number(row.uid))?.add(row.game);
    if (rows.length < 100) break;
  }
  const games = [...new Set([...matches.values()].filter(set => set.size === 1).flatMap(set => [...set]))];
  const details = games.length ? z.array(detail).parse(await query('games',
    'fields id,name,first_release_date,summary,cover.image_id,genres.name,url,alternative_names.name,game_type.type,version_parent,parent_game; where id = ('+games.join(',')+'); limit 25;')) : [];
  return ids.map(appId => {
    const mapped = [...matches.get(appId)!];
    if (!mapped.length) return { appId, reason: 'No catalog match', missing: true };
    if (mapped.length !== 1) return { appId, reason: 'Multiple catalog matches' };
    const rows = details.filter(row => row.id === mapped[0]);
    const row = rows[0];
    if (rows.length !== 1 || !row?.game_type) return { appId, reason: 'Missing game details' };
    if (searchKey(row.game_type.type) !== 'main game' || row.parent_game || row.version_parent || /\b(demo|playtest|prologue)\b/i.test(row.name ?? ''))
      return { appId, reason: 'Unsupported game type or edition', skipped: true };
    return { appId, work: convert(row) };
  });
}

export function planWishlist(state: LibraryState, matches: SteamMatch[]): Decision[] {
  const existing = new Set(state.works.map(w => w.id));
  const records = new Map(state.records.map(r => [r.workId, r]));
  const names = new Set<string>();
  const remember = (w: Work) => [w.title, ...(w.aliases ?? [])].map(searchKey).filter(Boolean).forEach(n => names.add(n));
  state.works.filter(w => w.type === 'games').forEach(remember);
  const selected = new Set<string>();
  return matches.map(({appId, work, reason, skipped}): Decision => {
    if (!work) return {appId, outcome: skipped ? 'skipped' : 'review', reason: reason ?? 'Unknown match'};
    const info = {appId, workId: work.id, title: work.title};
    const record = records.get(work.id);
    if (record) return {...info, outcome: record.deletedAt ? 'skipped' : 'tracked', reason: record.deletedAt ? 'Previously removed' : 'Already tracked'};
    if (selected.has(work.id)) return {...info, outcome:'skipped', reason:'Duplicate catalog game'};
    if (existing.has(work.id) || existing.has('manual:steam:'+appId) ||
        [work.title,...(work.aliases ?? [])].some(n => names.has(searchKey(n))))
      return {...info, outcome:'review', reason:'Possible existing game'};
    selected.add(work.id);
    remember(work);
    return {...info, outcome:'new', reason:'Unique Steam match'};
  });
}
