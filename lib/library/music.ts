import { z } from 'zod';
import type { LibraryState, Work } from './model.ts';

export const formats = ['Vinyl','CD','Digital'] as const;
export const ownedFormats = z.array(z.enum(formats)).max(formats.length).refine(v => new Set(v).size === v.length);
const label = z.string().trim().min(1).max(300);
export const mbEntity = z.enum(['artist','release','release-group','recording']);
export const mbLink = z.object({entity:mbEntity,id:z.uuid(),group:z.uuid().optional()}).strict()
  .refine(m=>!m.group || m.entity==='release');
export type MusicLink = z.infer<typeof mbLink>;
export const musicSchema = z.object({
  musicBrainz:mbLink.optional(),
  kind:z.enum(['album','artist','track']),
  release:label.optional(),
  credits:z.array(label).max(40),
  edition:label.optional(),
  tracks:z.array(label).max(300).optional(),
}).strict().refine(m=>m.kind==='artist'
  ? !m.credits.length && !m.edition && !m.tracks && !m.release
  : m.credits.length>0 && (m.kind==='album' ? !m.release : !m.tracks && !m.edition), 'Check the music type and credits.')
  .refine(m=>!m.musicBrainz || (m.kind==='album' ? ['release','release-group'].includes(m.musicBrainz.entity)
    : m.musicBrainz.entity === (m.kind==='track' ? 'recording' : 'artist')), 'Check the MusicBrainz item type.');
export type Music = z.infer<typeof musicSchema>;
export function musicLabel(work:Work) {
  const m = work.music;
  return m?.kind === 'artist' ? 'Artist' : m ? [m.credits.join(', '), m.edition, m.release, m.kind === 'track' && 'Track'].filter(Boolean).join(' · ') : '';
}

// Dates are calendar values supplied by the listener, never UTC buckets.
export function listeningMonth(state:LibraryState, month:string) {
  const titles = new Map(state.works.map(work=>[work.id,work]));
  const counts = new Map<Work,number>();
  let albums=0, tracks=0;
  for (const event of state.events) {
    if (event.deletedAt || event.kind!=='listen' || !event.date?.startsWith(month+'-')) continue;
    const work=titles.get(event.workId);
    if (!work?.music || work.music.kind==='artist') continue;
    if (work.music.kind==='album') albums++;
    else tracks++;
    counts.set(work,(counts.get(work) ?? 0)+1);
  }
  return {albums,tracks,titles:counts.size,top:[...counts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5)};
}

// Keep the private parent reference out of the track's public metadata.
// Guest snapshots contain no albumId, and removing either record hides the link.
export function musicLabels(state:LibraryState) {
  const active = new Map(state.records.filter(r=>!r.deletedAt).map(r=>[r.workId,r]));
  const albums = new Map(state.works.filter(w=>w.music?.kind==='album' && active.has(w.id)).map(w=>[w.id,w]));
  function describe(work:Work) {
    const id = active.get(work.id)?.albumId;
    const parent = id && albums.get(id);
    if (!parent) return musicLabel(work);
    const album = [parent.title,parent.music?.edition,parent.year].filter(Boolean).join(' · ');
    return musicLabel(work)+' · '+album+' (private link)';
  }
  function title(work?:Work) {
    return work?.music ? [work.title,describe(work),work.year].filter(Boolean).join(' · ') : work?.title;
  }
  return {describe,title};
}
