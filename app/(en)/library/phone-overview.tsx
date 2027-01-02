import { useRef, useState, type ReactNode, type TouchEvent } from 'react';
import type { DiaryEvent, LibraryRecord, LibraryState, Work } from '../../../lib/library/model';
import { positionText } from '../../../lib/library/books';
import { mediaByType, typeNames } from '../../../lib/library/media';
import { diaryLabel, stepFor } from '../../../lib/library/quick-add';
import { Icon, Stars } from './controls';
import { Cover } from './cover';

type Open = (work: Work) => void;

function useSwipe(change: (direction: number) => void) {
  const start = useRef<{x:number; y:number} | null>(null);
  return {
    onTouchStart(event: TouchEvent) {
      const touch = event.touches[0];
      start.current = event.touches.length === 1 && touch.clientX > 22 && touch.clientX < window.innerWidth-22
        ? {x:touch.clientX,y:touch.clientY} : null;
    },
    onTouchCancel() { start.current = null; },
    onTouchEnd(event: TouchEvent) {
      const origin = start.current;
      start.current = null;
      if (!origin || event.touches.length || !event.changedTouches.length) return;
      const touch = event.changedTouches[0];
      const x = touch.clientX-origin.x, y = touch.clientY-origin.y;
      if (Math.abs(x)>48 && Math.abs(x)>2*Math.abs(y)) change(x<0 ? 1 : -1);
    },
  };
}

export function ShelfFan({works, label, open}: {works:Work[]; label:string; open:Open}) {
  if (!works.length) return null;
  return <div className="shelf-fan" role="group" aria-label={label}>
    {works.map((work, index) => {
      const offset = index-(works.length-1)/2;
      return <button type="button" key={work.id} aria-label={work.title} onClick={()=>open(work)}
        style={{
          transform:'translateY('+(offset*offset*4)+'%) rotate('+(offset*7.5)+'deg) scale('+(1-Math.abs(offset)*.035)+')',
          zIndex:5-Math.ceil(Math.abs(offset)),
        }}>
        <span className="phone-cover" data-kind={work.type}><Cover work={work} eager /></span>
      </button>;
    })}
  </div>;
}

function activity(work:Work, record:LibraryRecord) {
  const media = mediaByType[work.type];
  if (media.episodic && record.episodes) return 'Season '+record.season+' · Episode '+record.episodes;
  if (work.type === 'games' && (record.hours != null || record.platform)) {
    const minutes = Math.round((record.hours ?? 0)*60);
    const played = [Math.floor(minutes/60) ? Math.floor(minutes/60)+'h' : '',minutes%60 ? minutes%60+'m' : ''].filter(Boolean).join(' ');
    return [played,record.platform].filter(Boolean).join(' · ') || media.labels.active;
  }
  if (work.book) return positionText(work,record.reading) || work.format || media.labels.active;
  if (record.chapter) return 'Chapter '+record.chapter;
  return work.music?.credits.join(', ') || media.labels.active;
}

export function PhoneContinue({work,record,open,advance,log,edit,busy}: {
  work:Work; record:LibraryRecord; open:Open; advance:()=>void; log:()=>void; edit:()=>void; busy:boolean;
}) {
  const step = stepFor(work,record,'','preview');
  const update = !!work.book || work.type === 'comics';
  const label = work.book?'Update reading progress':step?.label ?? (update?'Update progress':work.type==='games'?'Log session':mediaByType[work.type].log);
  return <div className="resume-row">
    <button type="button" className="resume-title" onClick={()=>open(work)}>
      <Cover work={work} />
      <span><span className="sr-only">View </span><strong dir="auto">{work.title}</strong>{' '}
        <small dir="auto">{activity(work,record)}</small></span>
    </button>
    {work.book && step && <button type="button" className="read-next"
      title={step.label} disabled={busy} onClick={advance}>
      {step.label.startsWith('+') ? step.label : <>+1<span className="sr-only"> · {step.label}</span></>}
    </button>}
    {work.music?.kind!=='artist' && <button type="button" className="resume-step" aria-label={label}
      title={label} disabled={busy} onClick={work.book ? edit : step ? advance : update ? edit : log}>
      <span>{work.book?<svg className="edit-position" aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5 4 4M4 20l5-1 12-12-4-4L5 15Z"/></svg>
        : <Icon name={step?'check':'plus'}/>}</span>
    </button>}
  </div>;
}

export function PhoneSpotlight({picks,home,open,action}: {
  picks:Work[]; home:LibraryState; open:Open; action?:(work:Work)=>ReactNode;
}) {
  const [selected,select] = useState('');
  const index = Math.max(0, picks.findIndex(item=>item.id===selected));
  const at = (by:number)=>picks[(index+by+picks.length)%picks.length];
  const change = (by:number)=>{ if (picks.length>1) select(at(by).id); };
  const swipe = useSwipe(change);
  const work = picks[index];
  if (!work) return null;
  const record = home.records.find(r=>r.workId===work.id);
  const active = record?.status==='active';
  const step = active && stepFor(work,record,'','preview');
  const episodic = step && mediaByType[work.type].episodic;
  const primary = action?.(work);
  return <section className="focus-pick" aria-label="Spotlight" {...swipe}
    onKeyDown={event=>{
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key==='ArrowRight' || event.key==='ArrowLeft') {
        event.preventDefault();
        change(event.key==='ArrowRight'?1:-1);
      }
    }}>
    <div className="focus-track">
      {picks.length>1 && <button className="focus-side" aria-label={'Previous pick · '+at(-1).title} onClick={()=>change(-1)}>
        <span className="phone-cover" data-kind={at(-1).type}><Cover work={at(-1)} /></span>
      </button>}
      <button className="focus-front" aria-label={'Open '+work.title} onClick={()=>open(work)}>
        <span className="phone-cover" data-kind={work.type}><Cover work={work} eager /></span>
      </button>
      {picks.length>1 && <button className="focus-side" aria-label={'Next pick · '+at(1).title} onClick={()=>change(1)}>
        <span className="phone-cover" data-kind={at(1).type}><Cover work={at(1)} /></span>
      </button>}
    </div>
    <div aria-live="polite" aria-atomic="true">
      <p className="folio-label">{episodic && active ? 'Season '+record.season+' · Episode '+(record.episodes+1) : active?'Continue':'Featured pick'}</p>
      <h2 dir="auto">{work.title}</h2>
      <p className="focus-context" dir="auto">{active && !episodic ? activity(work,record) :
        [work.music?.credits.join(', ') || work.book?.authors.join(', ') || typeNames[work.type],work.year].filter(Boolean).join(' · ')}</p>
    </div>
    <div className="focus-actions">
      {primary}
      <button className={primary?'secondary':'primary'} aria-label="View title" onClick={()=>open(work)}>
        {primary?<Icon name="more"/>:'View title'}
      </button>
    </div>
  </section>;
}

// Diary dates are calendar days. Keep the selected day stable across time zones and DST.
const day = (iso:string) => new Date(iso+'T12:00:00Z');
const shift = (iso:string,by:number) => {
  const date = day(iso);
  date.setUTCDate(date.getUTCDate()+by);
  return date.toISOString().slice(0,10);
};
const dateLabel = (iso:string,options:Intl.DateTimeFormatOptions) =>
  day(iso).toLocaleDateString('en-US',{...options,timeZone:'UTC'});
const entries = (n:number) => n+(n===1?' entry':' entries');

export function phoneActivity(work:Work,event:DiaryEvent){
  const label=diaryLabel(work,event);
  const reading=[
    event.pagesRead && event.pagesRead+(event.pagesRead===1?' page':' pages'),
    event.chaptersRead && event.chaptersRead+(event.chaptersRead===1?' chapter':' chapters'),
  ].filter(Boolean).join(' · ');
  return [(event.kind==='episodes'?'Watched '+label:label)+(reading?' '+reading:''),
    work.music?.credits.join(', ')].filter(Boolean).join(' · ');
}

export function PhoneJournal({home,open,link,today}: {
  home:LibraryState; open:Open; link:ReactNode; today:string;
}) {
  const counts = new Map<string,number>();
  let latest = '';
  for (const event of home.events) {
    if (!event.date) continue;
    counts.set(event.date,(counts.get(event.date)??0)+1);
    if (event.date>latest) latest=event.date;
  }
  const [chosen,choose] = useState('');
  const selected = chosen || latest || today;
  const start = shift(selected,-day(selected).getUTCDay());
  const last = latest>today?latest:today;
  const change = (direction:number) => {
    const next = shift(selected,direction*7);
    if (next <= last) choose(next);
    else if (shift(start,7)<=last) choose(last);
  };
  const swipe = useSwipe(change);
  const items = home.events.filter(e=>e.date===selected).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const works = new Map(home.works.map(w=>[w.id,w]));
  return <section className="week-journal" aria-label="Journal">
    <div className="week-picker" {...swipe}>
      <div className="month">
        <h2>{dateLabel(selected,{month:'long'})} <span>{selected.slice(0,4)}</span></h2>
        <button aria-label="Previous week" onClick={()=>change(-1)}><Icon name="chevron"/></button>
        <button aria-label="Next week" disabled={shift(start,7)>last} onClick={()=>change(1)}><Icon name="chevron"/></button>
      </div>
      <div className="week-days" role="group" aria-label="Choose a day">
        {Array.from({length:7},(_,i)=>{
          const iso = shift(start,i), count = counts.get(iso)??0;
          const weekday = dateLabel(iso,{weekday:'short'});
          const number = day(iso).getUTCDate();
          const name = weekday+' '+number+' '+dateLabel(iso,{month:'long',year:'numeric'});
          return <button key={iso} type="button" aria-label={name+' · '+entries(count)}
            disabled={iso>last} data-entries={!!count} aria-pressed={selected===iso}
            aria-current={iso===today?'date':undefined} onClick={()=>choose(iso)}>
            {weekday} <span>{number}</span>
          </button>;
        })}
      </div>
    </div>
    <div className="journal-day" aria-live="polite">
      <h3>{selected===today?'Today, ':''}{dateLabel(selected,{month:'short',day:'numeric'})}</h3>
      <span>{entries(items.length)}</span>
    </div>
    {!items.length && <p className="muted">No entries on this day.</p>}
    {items.slice(0,10).map((event,index)=>{
      const work=works.get(event.workId)!;
      return <button key={event.id} className="day-entry" type="button" onClick={()=>open(work)}>
        <Cover work={work} eager={index<3}/>
        <span>
          <strong dir="auto">{work.title}</strong>
          <small dir="auto">{phoneActivity(work,event)}</small>
          {event.rating!=null && <Stars rating={event.rating}/>}
          {event.review && <em dir="auto">{event.spoiler?'Spoiler hidden':event.review}</em>}
        </span>
      </button>;
    })}
    <div className="week-links">
      {selected!==today && <button className="text-button" onClick={()=>choose(today)}>Today</button>}
      {link}
    </div>
  </section>;
}
