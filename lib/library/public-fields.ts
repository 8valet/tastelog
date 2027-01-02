import type { DiaryEvent, LibraryList, LibraryRecord, Work } from './model.ts';

// Only fields explicitly selected here can cross the publication boundary.
// Keep catalog identity separate from private import provenance.
export function publicWork(w: Work): Work {
  return {
    id: w.id, type: w.type, title: w.title, year: w.year, poster: w.poster,
    genres: [...w.genres], episodes: w.episodes, seasons: w.seasons, summary: w.summary,
    provider: w.provider, providerId: w.providerId, sourceUrl: w.sourceUrl,
    ...(w.format !== undefined && { format: w.format }),
    ...(w.music && { music:structuredClone(w.music) }),
    ...(w.book && { book:structuredClone(w.book) }),
    ...(w.aliases !== undefined && { aliases: [...w.aliases] }),
  };
}
export function publicRecord(r: LibraryRecord): LibraryRecord {
  return {
    workId: r.workId, status: r.status, rating: r.rating, favorite: r.favorite,
    visibility: 'public', addedAt: r.addedAt, updatedAt: r.updatedAt, deletedAt: null,
    notes: '', episodes: 0, season: 1, platform: '', hours: null,
  };
}
export function publicEvent(e: DiaryEvent): DiaryEvent {
  return {
    id: e.id, workId: e.workId, date: e.date, rating: e.rating, review: e.review,
    spoiler: e.spoiler, kind: e.kind, episodeFrom: e.episodeFrom, episodeTo: e.episodeTo,
    season: e.season, createdAt: e.createdAt, updatedAt: e.updatedAt,
    visibility: 'public', deletedAt: null,
  };
}
export function publicList(l: LibraryList): LibraryList {
  return {
    ...(l.ranked && {ranked:true}),...(l.captions?.length && {captions:l.captions.filter(c=>l.workIds.includes(c.workId)).map(c=>({workId:c.workId,text:c.text}))}),
    id: l.id, name: l.name, description: l.description, workIds: [...l.workIds],
    visibility: 'public', updatedAt: l.updatedAt, deletedAt: null,
  };
}
