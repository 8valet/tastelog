import type {LibraryState, Work} from './model.ts';
import {types,typeNames} from './media.ts';

export function dailyShelf(state:LibraryState,today:string){
  const visible=state.preferences?.visibleTypes??types;
  const saved=new Map(state.records.filter(r=>!r.deletedAt).map(r=>[r.workId,r]));
  const titles=state.works.filter(w=>visible.includes(w.type)&&saved.has(w.id));
  const works=new Map(titles.map(w=>[w.id,w]));
  const favorites=titles.filter(w=>saved.get(w.id)?.favorite!=null);
  const rotate=Math.floor(Date.parse(today+'T00:00:00Z')/86400000);
  const spot=favorites.length?favorites[Math.abs(rotate)%favorites.length]:undefined;
  const years=new Map<string,{count:number;ids:Set<string>;categories:Map<string,number>}>();
  const logged:string[]=[];
  let memory:Work|undefined,anniversary='',month=0;
  for(const entry of state.events){
    const {date,workId}=entry;
    const work=works.get(workId);
    if(!date||date>today||entry.deletedAt||!work)continue;
    logged.push(date);
    if(date.slice(0,7)===today.slice(0,7))month++;
    if(date<today && date.slice(5)===today.slice(5) && date>anniversary){
      anniversary=date;
      memory=work;
    }
    const year=date.slice(0,4);
    const row=years.get(year)??{count:0,ids:new Set<string>(),categories:new Map<string,number>()};
    row.count++;row.ids.add(workId);
    const name=typeNames[work.type];
    row.categories.set(name,1+(row.categories.get(name)??0));
    years.set(year,row);
  }
  const counts=visible.map(type=>({type,count:titles.filter(w=>w.type===type).length})).filter(t=>t.count);
  logged.sort();
  const milestones=[1,10,50,100,250,500,1000,2500,5000,10000,20000].filter(n=>n<=logged.length)
    .map(n=>({n,date:logged[n-1]}));
  return {month,spot,memory,anniversary,counts,milestones,total:titles.length,
    years:Array.from(years,([year,row])=>({year,entries:row.count,unique:row.ids.size,
      top:[...row.categories].sort(([a,x],[b,y])=>y-x||a.localeCompare(b))[0][0]}))
      .sort((a,b)=>b.year.localeCompare(a.year))};
}
