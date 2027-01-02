import {z} from 'zod';
import {types} from './media.ts';
import type {LibraryState,Work} from './model.ts';
import {upcoming} from './calendar.ts';

const feed=z.array(z.object({
  region:z.string().regex(/^[A-Z]{2}$/),type:z.enum(types),
  title:z.string().trim().min(1).max(500),year:z.number().int().min(1800).max(2200),
  date:z.iso.date(),confirmed:z.boolean()
}).strict()).min(1).max(2000);
export type Release=z.infer<typeof feed>[number];

export function readCalendar(raw:string){
  if(raw.length>500000)throw Error('Choose a calendar under 500 KB.');
  try{return feed.parse(JSON.parse(raw));}
  catch{throw Error('Check the calendar format. Use the example as a template.');}
}

export function dateMatches(state:LibraryState,rows:Release[],region:string,today:string,category:Work['type']|''){
  const records=new Map(state.records.filter(r=>!r.deletedAt).map(r=>[r.workId,r]));
  const key=(x:Pick<Work,'type'|'title'|'year'>)=>JSON.stringify([x.type,x.title.trim().toLowerCase(),x.year]);
  const byTitle=new Map<string,Work|null>();
  for(const w of state.works){
    if(!records.has(w.id)||(category&&category!==w.type))continue;
    byTitle.set(key(w),byTitle.has(key(w))?null:w);
  }
  const selected=new Map<string,Set<string>>();
  for(const row of rows){
    if(!row.confirmed||row.region!==region||row.date<today)continue;
    const id=key(row);
    if(!selected.has(id))selected.set(id,new Set());
    selected.get(id)!.add(row.date);
  }
  return [...selected].flatMap(([id,dates])=>{
    const work=byTitle.get(id);
    if(!work||dates.size!==1||records.get(work.id)?.releaseDate)return [];
    return [{work,date:[...dates][0]}];
  }).sort((a,b)=>a.date.localeCompare(b.date));
}

export function dueSoon(state:LibraryState,today:string){
  const tomorrow=new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10);
  return upcoming(state,today,'').filter(({date})=>date<=tomorrow);
}
