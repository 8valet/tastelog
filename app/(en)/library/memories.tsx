import {useMemo,useState} from 'react';
import {memories,publicCounts,type Recap} from '../../../lib/library/memories';
import {typeNames,types,type MediaType} from '../../../lib/library/media';
import type {Actions} from './identity';
import {Cover} from './cover';
import {periodName,useChoice} from './journal-tools';
import {useRatingScale} from './controls';

function Bars({values}:{values:[string,number][]}){
  const max=Math.max(1,...values.map(v=>v[1]));
  return <div>{values.map(([key,value])=><div className="memory-bar" key={key}>
    <span>{key}</span><meter aria-label={key} max={max} value={value}/><strong>{value}</strong>
  </div>)}</div>;
}
export function SharedMemory({card}:{card:Recap}){
  return <section className="memory-card">
    <p>TasteLog · {card.period}</p>
    <h3>{card.titles} {card.titles===1?'title':'titles'}</h3>
    <p>{card.entries} published diary {card.entries===1?'entry':'entries'}</p>
    <p>{card.categories.map(t=>typeNames[t]).join(' · ')}</p>
  </section>;
}
function download(card:Recap){
  // Values are a validated period, integers and fixed category labels only.
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="100%" height="100%" fill="#101112"/><g font-family="sans-serif" fill="#fafafa"><text x="72" y="110" font-size="38">TasteLog / '+card.period+'</text><text x="72" y="340" font-size="128">'+card.titles+(card.titles===1?' title':' titles')+'</text><text x="76" y="450" font-size="42">'+card.entries+(card.entries===1?' published diary entry':' published diary entries')+'</text><text x="76" y="620" font-size="26">'+card.categories.map(t=>typeNames[t]).join(' · ').replaceAll('&','&amp;')+'</text></g></svg>';
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  link.download='TasteLog-'+card.period+'.svg';
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
export function Memories({state,save,busy,embedded=false}:Actions & {embedded?:boolean}){
  const {scale}=useRatingScale();
  const [scores]=useChoice('scores',['show','hide']);
  const enabled=state.preferences?.visibleTypes??types;
  const [chosen,choose]=useState<MediaType[]>([...enabled]);
  const categories=useMemo(()=>chosen.filter(t=>enabled.includes(t)),[chosen,enabled]);
  const works=new Map(state.works.map(w=>[w.id,w]));
  const dates=state.events.flatMap(e=>e.date&&!e.deletedAt&&enabled.includes(works.get(e.workId)!.type)?[e.date.slice(0,4),e.date.slice(0,7)]:[]);
  const periods=[...new Set(dates)].sort().reverse();
  const [period,set]=useState(periods[0]??String(new Date().getFullYear()));
  const stats=useMemo(()=>memories(state,period,categories),[state,period,categories]);
  const card=publicCounts(state,period,categories);
  const published=state.publishedProfile?.recap;
  const worksByRating=stats.highlights.slice(0,4);
  return <section className="report">
    <p>Private · dated diary entries only</p>
    {!!published && <button className="secondary" disabled={busy} onClick={()=>save({op:'share-recap',card:null},'Recap removed.')}>Unshare recap · {published.period}</button>}
    <label className="form-field">Recap period<select value={period} onChange={e=>set(e.target.value)}>
      {periods.map(p=><option value={p} key={p}>{embedded?periodName(p):p}</option>)}
    </select></label>
    <div className="editor-actions">{enabled.map(t=><button className="secondary" aria-pressed={categories.includes(t)} key={t} onClick={()=>choose(categories.includes(t)?categories.filter(x=>x!==t):[...categories,t])}>{typeNames[t]}</button>)}</div>
    {!stats.total?<p>No dated entries in this selection.</p>:<>
      <h3>{stats.unique} {stats.unique===1?'title':'titles'} in {embedded?periodName(period):period}</h3>
      <p>{stats.total} entries · {stats.repeat} additional visits · {stats.discoveries} first recorded here</p>
      <p>{stats.prior} entries in {embedded?periodName(stats.previous):stats.previous} · {stats.undated} undated entries excluded across this selection</p>
      <Bars values={stats.categories.map(([id,value])=>[typeNames[id as MediaType],value])}/>
      {stats.episodes>0 && <p>{stats.episodes} episodes logged, including repeats</p>}
      {!!stats.episodeTypes.length&&<Bars values={stats.episodeTypes.map(([id,n])=>[typeNames[id as MediaType]+' episodes',n])}/>}
      {!!stats.completions.length&&<><h4>Watches and finishes, including repeats</h4><Bars values={stats.completions.map(([id,n])=>[typeNames[id as MediaType],n])}/></>}
      {stats.sessions>0 && <p>{stats.sessions} game sessions · {stats.minutes} recorded minutes</p>}
      {!!(stats.pages||stats.chapters)&&<p>{stats.pages} pages and {stats.chapters} chapters explicitly recorded</p>}
      {!!(stats.albums||stats.tracks)&&<><p>{stats.albums} album plays · {stats.tracks} track plays</p>
        <h4>Artist credits by plays</h4><Bars values={stats.artists.slice(0,5)}/></>}
      <p>Totals exclude estimates, lifetime hours and listening summaries.</p>
      {scores==='show'&&!!worksByRating.length&&<><h4>Highest-rated discoveries</h4><div className="signature-row">{worksByRating.map(([id,n])=><div key={id}><Cover work={works.get(id)!}/>{works.get(id)!.title} · {n*scale/5}/{scale}</div>)}</div></>}
      {!!stats.favorites.length&&<p>Favorites and likes · {stats.favorites.slice(0,6).map(id=>works.get(id)?.title).join(', ')}</p>}
      <details className="utility"><summary>Activity and taste</summary>
        <h4>Most active {period.length===4?'months':'days'}</h4><Bars values={stats.activity}/>
        <h4>Genres by distinct title</h4><Bars values={stats.genres.slice(0,10)}/>
        {stats.priorGenres.length>0&&<><h4>Genres in {stats.previous}</h4><Bars values={stats.priorGenres.slice(0,10)}/></>}
        {scores==='show'&&!!stats.scores.length&&<><h4>Diary ratings</h4><Bars values={stats.scores.map(([k,n])=>[String(Number(k)*scale/5)+' / '+scale,n])}/></>}
      </details>
      <details className="utility"><summary>Preview public recap</summary>
        {card?<><SharedMemory card={card}/>
          <p>Only counts from public entries and the selected category names are included. A changed count removes the card. Downloaded copies cannot be recalled.</p>
          <div className="editor-actions"><button className="secondary" onClick={()=>download(card)}>Download SVG</button>
          {state.publishedProfile?<button className="primary" disabled={busy} onClick={()=>save({op:'share-recap',card},'Recap published.')}>Publish this recap</button>:<p>Publish a profile to share this card.</p>}</div></>:<p>No public entries in this period.</p>}
      </details>
    </>}
  </section>;
}
