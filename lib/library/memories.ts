import {z} from 'zod';
import {types,type MediaType} from './media.ts';
import type {LibraryState} from './model.ts';
export const period=z.string().regex(/^\d{4}(-(?:0[1-9]|1[0-2]))?$/);
export const recapCard=z.object({
  period, categories:z.array(z.enum(types)).min(1).max(types.length).refine(v=>new Set(v).size===v.length),
  entries:z.number().int().positive().max(20000),titles:z.number().int().positive().max(5000),
}).strict();
export type Recap=z.infer<typeof recapCard>;
export function publicCounts(s:LibraryState,range:string,categories:MediaType[]):Recap|null{
  const allowed=new Set(s.works.filter(w=>categories.includes(w.type)).map(w=>w.id));
  const logs=s.events.filter(e=>!e.deletedAt && e.visibility==='public' && allowed.has(e.workId) && e.date?.startsWith(range));
  return logs.length?{period:range,categories,entries:logs.length,titles:new Set(logs.map(e=>e.workId)).size}:null;
}
export function previousPeriod(range:string){
  const [y,m]=range.split('-').map(Number);
  return m? m===1?(y-1)+'-12':y+'-'+String(m-1).padStart(2,'0'):String(y-1);
}
function ranked(map:Map<string,number>){
  return [...map.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
}
function count(map:Map<string,number>,name:string,n=1){map.set(name,(map.get(name)??0)+n);}
export function memories(s:LibraryState,range:string,categories:MediaType[]){
  const works=new Map(s.works.filter(w=>categories.includes(w.type)).map(w=>[w.id,w]));
  const entries=s.events.filter(e=>!e.deletedAt&&works.has(e.workId));
  const group=new Map<string,number>(),genres=new Map<string,number>(),artists=new Map<string,number>();
  const scores=new Map<string,number>(),activity=new Map<string,number>(),plays=new Map<string,number>();
  const seen=new Set<string>(),first=new Map<string,string>();
  const previous=previousPeriod(range);
  const earlier=new Set<string>(),priorGenres=new Map<string,number>(),completions=new Map<string,number>();
  const episodeTypes=new Map<string,number>();
  let undated=0,prior=0,sessions=0,minutes=0,episodes=0,albums=0,tracks=0,pages=0,chapters=0,finishes=0;
  const logs=entries.filter(e=>{
    if(!e.date){undated++;return false;}
    if(e.date.startsWith(previous)){
      prior++;
      if(!earlier.has(e.workId))for(const genre of new Set(works.get(e.workId)!.genres))count(priorGenres,genre);
      earlier.add(e.workId);
    }
    if(e.date<(first.get(e.workId)??'9999-99-99'))first.set(e.workId,e.date);
    return e.date.startsWith(range);
  });
  for(const e of logs){
    const w=works.get(e.workId)!;
    count(group,w.type);
    count(activity,e.date!.slice(0,range.length===4?7:10));
    if(e.rating)count(scores,String(e.rating));
    if(!seen.has(w.id))for(const genre of new Set(w.genres))count(genres,genre);
    seen.add(w.id);
    if(e.kind==='session'){sessions++;minutes+=e.minutes??0;}
    if(e.kind==='episodes'){
      const length=e.episodeTo!-e.episodeFrom!+1;
      episodes+=length;
      count(episodeTypes,w.type,length);
    }
    if(e.kind==='completion'||(w.type==='movies'&&e.kind==='watch')){
      count(completions,w.type);
      if(e.kind==='completion')finishes++;
    }
    pages+=e.pagesRead??0;
    chapters+=e.chaptersRead??0;
    if(w.music && e.kind==='listen'){
      if(w.music.kind==='album')albums++;
      if(w.music.kind==='track')tracks++;
      count(plays,w.id);
      for(const a of new Set(w.music.credits))count(artists,a);
    }
  }
  const discoveries=[...seen].filter(id=>first.get(id)?.startsWith(range));
  const rated=new Map<string,number>();
  for(const e of logs)if(e.rating&&first.get(e.workId)?.startsWith(range))
    rated.set(e.workId,Math.max(rated.get(e.workId)??0,e.rating));
  return {total:logs.length,unique:seen.size,repeat:logs.length-seen.size,prior,previous,undated,sessions,minutes,episodes,albums,tracks,pages,chapters,finishes,
    completions:ranked(completions),episodeTypes:ranked(episodeTypes),priorGenres:ranked(priorGenres),
    categories:ranked(group),activity:ranked(activity),genres:ranked(genres),artists:ranked(artists),scores:ranked(scores),
    highlights:ranked(rated),plays:ranked(plays),discoveries:discoveries.length,
    favorites:s.records.filter(r=>seen.has(r.workId)&&!r.deletedAt&&(r.favorite||r.liked)).map(r=>r.workId)};
}
