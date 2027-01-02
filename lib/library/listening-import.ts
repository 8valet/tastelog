import { z } from 'zod';
import type { LibraryState, Work } from './model.ts';

// A forgiving text search is unsafe for identity. Preserve symbols, accents and punctuation.
const identity = (value:string) => value.trim().normalize('NFC').toLowerCase();

const key=z.string().trim().min(1).max(120);
export const listenSource=z.object({source:key,id:key,playedAt:z.iso.datetime({offset:true}).optional()}).strict();
const play=z.object({
  id:key, date:z.iso.date(), playedAt:listenSource.shape.playedAt,
  title:z.string().trim().min(1).max(500), artist:z.string().trim().min(1).max(300),
  kind:z.enum(['album','track']),
}).strict();
export const historyFile=z.object({source:key,complete:z.literal(true),plays:z.array(play).min(1).max(200)}).strict();
export type HistoryFile=z.infer<typeof historyFile>;
export const windowSchema=z.object({from:z.iso.date(),to:z.iso.date()}).strict().refine(({from,to})=>
  from<=to && Date.parse(to)-Date.parse(from)<=30*86400000,'Choose up to 31 days.');
export const listenBatch=z.object({
  op:z.literal('import-listens'), window:windowSchema, source:key,
  entries:z.array(z.object({play,workId:z.string().min(1).max(180),eventId:z.uuid()}).strict()).min(1).max(25),
}).strict();
export type ListenBatch=z.infer<typeof listenBatch>;
export const sourceKey=(source:string,id:string)=>JSON.stringify([source,id]);

function index(state:LibraryState) {
  const active=new Set(state.records.filter(r=>!r.deletedAt).map(r=>r.workId));
  const catalog=new Map<string,Work[]>();
  const key=(kind:string,title:string,artist:string)=>JSON.stringify([kind,identity(title),identity(artist)]);
  for (const w of state.works) {
    if(!active.has(w.id) || !w.music || w.music.kind==='artist') continue;
    for(const artist of new Set(w.music.credits.map(identity))) {
      const k=key(w.music.kind,w.title,artist);
      const items=catalog.get(k) ?? [];
      items.push(w);catalog.set(k,items);
    }
  }
  const seen=new Set(state.events.flatMap(e=>e.listenSource ? [sourceKey(e.listenSource.source,e.listenSource.id)] : []));
  return {seen, candidates:(p:HistoryFile['plays'][number])=>catalog.get(key(p.kind,p.title,p.artist)) ?? []};
}

export function reviewListens(state:LibraryState,file:HistoryFile,window:z.infer<typeof windowSchema>) {
  const {from,to}=windowSchema.parse(window);
  const {seen,candidates}=index(state);
  const unique=new Map<string,string>();
  const rows:{play:HistoryFile['plays'][number];options:Work[]}[]=[];
  let existing=0,skipped=0;
  for(const p of file.plays) {
    const previous=unique.get(p.id);
    if(previous && previous!==JSON.stringify(p)) throw new Error('Conflicting plays share the same source ID. Check your file.');
    unique.set(p.id,JSON.stringify(p));
    if(p.date<from || p.date>to) {skipped++;continue;}
    if(previous || seen.has(sourceKey(file.source,p.id))) {existing++;continue;}
    const options=candidates(p);
    if(!options.length) {skipped++;continue;}
    rows.push({play:p,options});
  }
  return {rows,existing,skipped};
}

// Revalidate every selected row against the current canonical document on save.
export function insertListens(state:LibraryState,batch:ListenBatch,now:string) {
  const {seen,candidates}=index(state);
  for(const {play:p,workId,eventId} of batch.entries) {
    const k=sourceKey(batch.source,p.id);
    if(seen.has(k)) continue;
    if(p.date<batch.window.from || p.date>batch.window.to || !candidates(p).some(w=>w.id===workId))
      throw new Error('A match changed. Review the listening file again.');
    if(state.events.length>=20000) throw new Error('The diary cannot hold this batch. No listens were imported.');
    seen.add(k);
    state.events.push({
      id:eventId,workId,date:p.date,kind:'listen',rating:null,spoiler:false,review:'',visibility:'private',
      season:1,episodeFrom:null,episodeTo:null,diaryOnly:true,createdAt:now,updatedAt:now,deletedAt:null,
      listenSource:{source:batch.source,id:p.id,...(p.playedAt && {playedAt:p.playedAt})},
    });
  }
}
