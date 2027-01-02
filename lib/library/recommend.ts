import type {LibraryState, Work} from './model.ts';
import {searchKey} from './text.ts';
export const modes=['Tonight','Relaxing','Finish something','Forgotten plans','Outside my usual genres','Revisit a favorite'] as const;
export function recommend(state:LibraryState,types:Work['type'][],mode:string,minutes:number,keyword:string,now:number){
  const records=new Map(state.records.filter(r=>!r.deletedAt).map(r=>[r.workId,r]));
  const enabled=state.preferences?.visibleTypes;
  const visible=state.works.filter(w=>(!enabled||enabled.includes(w.type))&&w.music?.kind!=='artist');
  const genreVotes=new Map<string,number>();
  for(const w of visible){
    const r=records.get(w.id);
    if(r && (r.favorite||r.liked||(r.rating??0)>=4))
      for(const genre of w.genres)genreVotes.set(genre,(genreVotes.get(genre)??0)+1);
  }
  const recent=new Map<string,string>();
  for(const event of state.events)if(!event.deletedAt&&event.date&&event.date>(recent.get(event.workId)??''))
    recent.set(event.workId,event.date);
  return visible.flatMap(work=>{
    const r=records.get(work.id);
    if(!r||!types.includes(work.type))return [];
    const tags=[...work.genres,...(r.tags??[])];
    const words=searchKey(tags.join(' '));
    if(keyword && !words.includes(searchKey(keyword)))return [];
    if(minutes && (!r.duration||r.duration>minutes))return [];
    const age=Math.max(0,Math.floor((now-Date.parse(recent.get(work.id)??r.updatedAt))/86400000));
    const favorite=!!(r.favorite||r.liked||(r.rating??0)>=4);
    const familiar=work.genres.filter(g=>genreVotes.has(g));
    const started=r.status==='active'||r.status==='paused';
    const reasons:string[]=[];
    if(mode==='Revisit a favorite'){
      if(!favorite||r.status!=='completed'||age<30)return [];
      reasons.push('A favorite or highly rated title last logged or updated '+age+' days ago');
    }else if(mode==='Finish something'){
      if(!started)return [];
      reasons.push(r.episodes?'Continue after S'+r.season+' E'+r.episodes:'Already in progress');
    }else{
      if(r.status!=='backlog'&&r.status!=='wishlist')return [];
      if(mode==='Forgotten plans' && age<90)return [];
      if(mode==='Relaxing' && !/cozy|calm|relax|peaceful|slice of life|comedy|ambient/.test(words))return [];
      if(mode==='Outside my usual genres' && (familiar.length||!work.genres.length||!genreVotes.size))return [];
      reasons.push(mode==='Forgotten plans'?'Waiting '+age+' days':r.status==='wishlist'?'On your wishlist':'In your plans');
    }
    if(familiar.length)reasons.push('You’ve enjoyed '+familiar[0]);
    if(keyword||mode==='Relaxing'||mode==='Outside my usual genres')reasons.push(tags.join(', '));
    if(r.duration)reasons.push(r.duration+' min estimate');
    return [{work,reasons,score:Math.min(365,age)/365+(favorite?2:0)+familiar.reduce((sum,g)=>sum+(genreVotes.get(g)??0),0)}];
  }).sort((a,b)=>b.score-a.score||a.work.title.localeCompare(b.work.title));
}
