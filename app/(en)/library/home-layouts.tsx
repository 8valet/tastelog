import {Backdrop} from './artwork';
import { useRef,useState } from 'react';
import type { LibraryState, Work } from '../../../lib/library/model';
import { mediaByType, typeNames } from '../../../lib/library/media';
import { Stars } from './controls';
import { Cover } from './cover';

type HomeProps = { home: LibraryState; open: (work: Work) => void };

export function Spotlight({ home, picks, open, caption, showDiary, action }: HomeProps & {
  picks: Work[]; caption?: string; showDiary: boolean; action?: (work:Work)=>React.ReactNode;
}) {
  const start=useRef<{x:number;y:number}|null>(null);
  const [selected, select] = useState('');
  const work = picks.find(item => item.id === selected) ?? picks[0];
  if (!work) return null;
  const record = home.records.find(item => item.workId === work.id);
  const review = showDiary && home.events.find(event =>
    event.workId === work.id && !event.spoiler && event.review.trim())?.review;
  return <section className="spotlight" aria-label="Spotlight" onTouchStart={e=>{
    const touch=e.touches[0];
    start.current=e.touches.length===1?{x:touch.clientX,y:touch.clientY}:null;
  }} onTouchEnd={e=>{
    if(!start.current||picks.length<2)return;
    const touch=e.changedTouches[0],dx=touch.clientX-start.current.x,dy=touch.clientY-start.current.y;
    start.current=null;
    if(Math.abs(dx)>48&&Math.abs(dx)>2*Math.abs(dy))select(picks[(picks.indexOf(work)+(dx>0?-1:1)+picks.length)%picks.length].id);
  }}>
    <Backdrop work={work}/>
    <div className="spotlight-poster" aria-hidden="true"><Cover key={work.id} work={work} eager /></div>
    <div className="spotlight-copy" aria-live="polite">
      <p className="folio-label">{record?.status==='active' && action?'Continue':'Featured pick'}</p>
      <h2><button type="button" onClick={() => open(work)} dir="auto">{work.title}</button></h2>
      <div className="spotlight-meta">{typeNames[work.type]}{work.year && ' · ' + work.year}<Stars rating={record?.rating} /></div>
      {(caption || review) && <p className="spotlight-note" dir="auto">{caption || review}</p>}
      <div className="editor-actions">{action?.(work)}<button className="secondary" onClick={()=>open(work)}>View title</button></div>
    </div>
    {picks.length > 1 && <div className="spotlight-controls" role="group" aria-label="Featured picks">
      {picks.map(pick => <button type="button" key={pick.id} aria-label={'Feature ' + pick.title}
        aria-pressed={pick.id === work.id} onClick={() => select(pick.id)} />)}
    </div>}
  </section>;
}

const verbs = { Watch:'Watched', Play:'Played', Read:'Read', Listen:'Listened' };

export function Journal({ home, open, link }: HomeProps & { link: React.ReactNode }) {
  const [filter, setFilter] = useState('Everything');
  const works = new Map(home.works.map(work => [work.id, work]));
  const events = [...home.events].sort((a,b) => (b.date ?? '').localeCompare(a.date ?? '') || b.createdAt.localeCompare(a.createdAt));
  const entries = events.length ? events : [...home.records].sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
  const group = (id: string) => verbs[mediaByType[works.get(id)!.type].group];
  const counts = new Map([['Everything', entries.length]]);
  for (const entry of entries) {
    const label = group(entry.workId);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const active = counts.has(filter) ? filter : 'Everything';
  const title = events.length ? 'Recent diary' : 'Recently updated';
  return <section className="journal" aria-label={title}>
    <div className="journal-filters" role="group" aria-label="Browse by activity">
      <p className="folio-label">Browse by activity</p>
      {Array.from(counts, ([label,count]) => <button type="button" key={label} aria-pressed={active === label}
        onClick={() => setFilter(label)}>{label}<span>{count}</span></button>)}
    </div>
    <div aria-live="polite">
      <div className="section-heading"><h2>{title}</h2>{link}</div>
      {entries.filter(entry => active === 'Everything' || active === group(entry.workId)).slice(0,5).map(entry => {
        const work = works.get(entry.workId)!;
        return <article className="journal-entry" key={'id' in entry ? entry.id : entry.workId}>
          <Cover work={work} />
          <div>
            <h3><button type="button" onClick={() => open(work)} dir="auto">{work.title}</button></h3>
            <div className="spotlight-meta">{typeNames[work.type]}{work.year && ' · ' + work.year}<Stars rating={entry.rating} /></div>
            {'review' in entry && entry.review && <p dir="auto">{entry.spoiler ? 'Spoiler hidden' : entry.review}</p>}
          </div>
          {'date' in entry && entry.date && <time dateTime={entry.date}>{entry.date}</time>}
        </article>;
      })}
    </div>
  </section>;
}
