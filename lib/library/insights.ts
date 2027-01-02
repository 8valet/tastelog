import type {LibraryState,Work} from './model.ts';

export function libraryInsights(state:LibraryState,today:string,category:Work['type']|''){
  const works=new Map(state.works.filter(w=>!category||w.type===category).map(w=>[w.id,w]));
  const records=state.records.filter(r=>!r.deletedAt&&works.has(r.workId));
  const events=state.events.filter(e=>!e.deletedAt&&works.has(e.workId));
  const end=Date.parse(today+'T00:00:00Z');
  const counts=new Map<string,number>();
  const frequency=new Map<string,number>();
  let minutes=0;
  for(const e of events){
    if(e.date)counts.set(e.date,(counts.get(e.date)??0)+1);
    frequency.set(e.workId,(frequency.get(e.workId)??0)+1);
    minutes+=e.minutes??0;
  }
  const days=Array.from({length:84},(_,i)=>{
    const date=new Date(end-(83-i)*86400000).toISOString().slice(0,10);
    return {date,count:counts.get(date)??0};
  });
  const leaders=(values:string[])=>{
    const tally=new Map<string,number>();
    for(const v of values)tally.set(v,(tally.get(v)??0)+1);
    return Array.from(tally).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,5);
  };
  const titles=records.map(r=>works.get(r.workId)!);
  const genres=leaders(titles.flatMap(w=>[...new Set(w.genres)]));
  const creators=leaders(titles.flatMap(w=>[...new Set(w.book?.authors??w.music?.credits??[])]));
  const scores=records.flatMap(r=>r.rating?[r.rating]:[]);
  const oldest=records.filter(r=>r.status==='backlog'||r.status==='wishlist')
    .sort((a,b)=>a.addedAt.localeCompare(b.addedAt)).slice(0,5).map(r=>works.get(r.workId)!);
  const frequent=Array.from(frequency).filter(([,n])=>n>1).sort((a,b)=>b[1]-a[1]).slice(0,5)
    .map(([id,count])=>({work:works.get(id)!,count}));
  const mean=scores.length?(scores.reduce((a,b)=>a+b,0)/scores.length).toFixed(1):null;
  return {days,minutes,creators,genres,frequent,oldest,mean,rated:scores.length,total:events.length};
}
