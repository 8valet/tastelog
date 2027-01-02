'use client';

import { useEffect, useRef, useState } from 'react';
import type { DiaryEvent, LibraryRecord, LibraryList, Work } from '../../../lib/library/model';
import { mediaByType, statusesFor, typeNames } from '../../../lib/library/media';
import { editionText, positionText } from '../../../lib/library/books';
import { diaryLabel, stepFor } from '../../../lib/library/quick-add';
import { musicLabel } from '../../../lib/library/music';
import {ProgressMeter} from './progress-meter';
import {Backdrop} from './artwork';
import { Cover } from './cover';
import { Stars, Icon, Modal, FieldSelect, RatingInput } from './controls';
import { HarborAction } from './connections';
import { useOffline } from './connection';

type Entry = { work: Work; record: LibraryRecord | null };
type PageProps = {
  work: Work; record?: LibraryRecord; owner: boolean; full: boolean; enabled: boolean;
  phone:boolean; updateReading:(work:Work)=>void;
  events: DiaryEvent[]; lists: LibraryList[]; busy: boolean;
  artwork?:React.ReactNode;
  edit: (work: Work) => void; log: (work: Work, session: boolean) => void;
  saveEdit: (patch:Partial<Pick<LibraryRecord,'status'|'rating'|'liked'|'releaseDate'|'season'|'episodes'|'hours'|'chapter'>>) => Promise<boolean>;
  error: string;
  advance: (work: Work, record: LibraryRecord) => void;
  editEvent: (event: DiaryEvent) => void;
  back: React.ReactNode; listLink: (list: LibraryList) => React.ReactNode;
};

function progress(work: Work, record: LibraryRecord) {
  if (work.type === 'games') return [record.platform,record.hours != null ? record.hours+' lifetime hours' : ''].filter(Boolean).join(' · ');
  if (mediaByType[work.type].episodic && record.episodes) return 'Season '+record.season+' · Episode '+record.episodes;
  if (record.chapter || record.reading) return [positionText(work,record.reading), record.chapter && 'Chapter '+record.chapter].filter(Boolean).join(' · ');
  return '';
}

function History({ work, events, owner, editEvent }: Pick<PageProps,'work'|'events'|'owner'|'editEvent'>) {
  const [limit, show] = useState(5);
  const ordered = [...events].sort((a,b)=>(b.date??'').localeCompare(a.date??'') || b.createdAt.localeCompare(a.createdAt));
  const sessions = events.filter(e=>e.kind==='session');
  const minutes = sessions.reduce((m,e)=>m+(e.minutes??0),0);
  return <section className="title-history">
    <h2>Diary <small>· {events.length}</small></h2>
    {!!sessions.length && <p className="muted">{sessions.length} {sessions.length===1?'session':'sessions'}{owner && minutes>0 && ' · '+minutes+' recorded minutes'}</p>}
    {!events.length && <p className="muted">{owner?'No entries yet. Log an experience to remember it here.':'No published entries.'}</p>}
    {ordered.slice(0,limit).map(event=><article key={event.id}>
      <div className="section-heading"><strong>{diaryLabel(work,event)}</strong><time dateTime={event.date??undefined}>{event.date??'Undated'}</time></div>
      <Stars rating={event.rating}/>
      {event.review && (event.spoiler?<details><summary>Reveal spoiler</summary><p dir="auto">{event.review}</p></details>:<p dir="auto">{event.review}</p>)}
      {owner && <div className="editor-actions"><small>{event.visibility==='private'?'Private':'Published'}</small><button className="text-button" onClick={()=>editEvent(event)}>Edit entry</button></div>}
    </article>)}
    {ordered.length>limit && <button className="secondary" onClick={()=>show(limit+10)}>Show more entries</button>}
  </section>;
}

// Remount by title and audience. The lightweight preview deliberately omits
// descriptions and owner notes, so only hydrate the selected index row.
export function TitlePage(props: PageProps) {
  const {work:initial,owner,full,enabled,busy,events,lists,phone}=props;
  const offline=useOffline();
  const [editing, setEditing] = useState(false);
  const editTrigger = useRef<HTMLButtonElement>(null);
  const closeEditor = () => { setEditing(false); requestAnimationFrame(()=>editTrigger.current?.focus()); };
  const [loaded,setLoaded]=useState<Entry|null>(null);
  const [failed,setFailed]=useState(false);
  const title=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{title.current?.focus({preventScroll:true});},[]);
  useEffect(()=>{
    if(full||offline)return;
    const controller=new AbortController();
    const query=new URLSearchParams({work:initial.id});
    if(!owner)query.set('preview','visitor');
    fetch('/api/library?'+query,{cache:'no-store',signal:controller.signal})
      .then(async res=>{
        if(!res.ok)throw Error();
        const data:Entry=await res.json();
        if(data.work.id!==initial.id)throw Error();
        if(!controller.signal.aborted)setLoaded(data);
      }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[initial.id,owner,full,offline]);
  const work=full?initial:loaded?.work??initial;
  const record=full?props.record:loaded?.record??props.record;
  const media=mediaByType[work.type];
  const status=work.music?.kind==='artist'?'Saved':statusesFor(work.type).find(([key])=>key===record?.status)?.[1];
  const canLog=owner && enabled && record && work.music?.kind!=='artist';
  const step=canLog && record ? stepFor(work,record,'','preview'):null;
  const memberships=lists.filter(list=>list.workIds.includes(work.id));
  const game=work.type==='games';
  const count=work.episodes;
  const amount=record && progress(work,record);
  const meta=[work.year,work.book?editionText(work):work.music?musicLabel(work):work.format,...work.genres].filter(Boolean);
  const reading=phone && !!work.book && record?.status==='active';
  const showFacts=!phone || (!full && !loaded) || work.summary || (media.episodic && count) ||
    work.book?.pages || work.book?.isbn || work.music?.tracks?.length || work.sourceUrl;
  return <article className={phone?'work-page phone-title-page':'work-page'}>
    <div className="work-nav">{props.back}<span>{owner ? record?.visibility==='public'?'Published record':record?'Private record':'Outside collection':'Visitor view'}</span>
      {phone && record && <button aria-label="Like title" aria-pressed={!!record.liked} disabled={busy}
        onClick={()=>props.saveEdit({liked:!record.liked})}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 21 3 12C-2 6 6-1 12 5 18-1 26 6 21 12Z"/></svg>
      </button>}
    </div>
    <section className="work-banner">
      <Backdrop work={work}/>
      {phone && <Cover work={work} className="phone-title-cover" eager/>}
      <div className="work-copy">
        <p className="folio-label">{typeNames[work.type]}{status && ' · '+status}</p>
        <h1 ref={title} tabIndex={-1} dir="auto">{work.title}</h1>
        <p>{meta.join(' · ')}</p>
        <Stars rating={record?.rating}/>
        {owner && amount && <p className="work-position">{amount}</p>}
        {owner&&record&&<ProgressMeter work={work} record={record}/>}
        {owner && <div className="editor-actions">
          {canLog && (reading ? <button className="primary" disabled={busy}
            onClick={()=>props.updateReading(work)}><Icon name="plus"/>Update reading progress</button> :
          <button className="primary" disabled={busy} onClick={()=>{
            if(step && record)props.advance(work,record);
            else props.log(work,game);
          }}><Icon name={phone&&step?'check':'plus'}/>{step?.label??(game?'Log session':media.log)}</button>)}
          {record && <button ref={editTrigger} className="secondary" disabled={busy||(!loaded&&!full)} onClick={()=>setEditing(true)}>Quick edit</button>}
          <button className="text-button" disabled={busy} onClick={()=>props.edit(work)}>More options</button>
          {canLog && (step || game || reading) && <button className="text-button" disabled={busy} onClick={()=>props.log(work,false)}>{media.episodic?'Log episodes':media.log}</button>}
        </div>}
      </div>
    </section>
    {editing && owner && record && <QuickEdit work={work} record={record} busy={busy} error={props.error} saveEdit={props.saveEdit} close={closeEditor}/>}
    {owner && media.episodic && record && <EpisodeProgress record={record} events={events}/>}
    <div className="work-columns">
      <section className="work-info">
        {!!showFacts && <div className="work-facts">
          {!phone && <Cover work={work} className="work-cover"/>}
          <div><h2>About</h2>
            {!full&&!loaded&&offline && <p role="status">More details will load when you reconnect.</p>}
            {!full&&!loaded&&!offline&&!failed && <p role="status">Loading details…</p>}
            {failed&&!loaded&&!offline&&!full && <p role="alert">Couldn’t load the full details. Reload to retry.</p>}
            {work.summary && <p dir="auto">{work.summary}</p>}
            {media.episodic && !!count && <p>{count} {count===1?'episode':'episodes'}{work.seasons?' · '+work.seasons+(work.seasons===1?' season':' seasons'):''}</p>}
            {work.book?.pages && <p>{work.book.pages} pages</p>}
            {work.book?.isbn && <p>ISBN {work.book.isbn}</p>}
            {!!work.music?.tracks?.length && <details><summary>Track listing</summary><ol>{work.music.tracks.map((t,i)=><li key={i}>{t}</li>)}</ol></details>}
            {!phone&&!work.summary && (full||loaded) && <p>{meta.join(' · ')||typeNames[work.type]}</p>}
            {work.sourceUrl && <a className="source-link" href={work.sourceUrl} target="_blank" rel="noreferrer">Catalog details <Icon name="arrow"/></a>}
          </div>
        </div>}
        {owner && enabled && <HarborAction work={work}/>}
        {owner&&record&&props.artwork}
        {owner && record?.notes && <details className="utility"><summary>Private notes</summary><p dir="auto">{record.notes}</p></details>}
        {!!memberships.length && <section className="work-lists"><h2>In lists</h2>{memberships.map(list=><div key={list.id}>
          {list.ranked && '#'+(list.workIds.indexOf(work.id)+1)+' · '}{props.listLink(list)}
          <p>{list.captions?.find(c=>c.workId===work.id)?.text}</p>
        </div>)}</section>}
      </section>

      <History work={work} events={events} owner={owner} editEvent={props.editEvent}/>
    </div>
  </article>;
}

export function QuickEdit({work,record,close,saveEdit,error,busy}: Pick<PageProps,'work'|'saveEdit'|'error'|'busy'> & {record:LibraryRecord;close:()=>void}) {
  const [status,setStatus]=useState(record.status);
  const [rating,setRating]=useState(record.rating?.toString()??'');
  const [release,setRelease]=useState(record.releaseDate??'');
  const [liked,setLiked]=useState(record.liked??false);
  return <Modal title="Quick edit" description={work.title} close={close}>
    <form onSubmit={async event=>{
      event.preventDefault();
      const data=new FormData(event.currentTarget);
      const patch={
        ...(data.has('episodes')&&{season:Number(data.get('season')),episodes:Number(data.get('episodes'))}),
        ...(data.has('hours')&&{hours:data.get('hours')?Number(data.get('hours')):null}),
        ...(data.has('chapter')&&data.get('chapter')!==''&&{chapter:Number(data.get('chapter'))})
      };
      if(await saveEdit({status,rating:rating?Number(rating):null,liked,releaseDate:release||null,...patch}))close();
    }}>
      {work.music?.kind!=='artist' && <FieldSelect label="Status" value={status} options={statusesFor(work.type)} onChange={v=>setStatus(v as LibraryRecord['status'])}/>}
      <RatingInput label="My current rating" value={rating} onChange={setRating}/>
      {mediaByType[work.type].episodic&&<div className="tracking-fields">
        <label className="form-field">Season<input name="season" type="number" min="1" max="10000" required defaultValue={record.season}/></label>
        <label className="form-field">Episode progress<input name="episodes" type="number" min="0" max="100000" required defaultValue={record.episodes}/></label>
      </div>}
      {work.type==='games'&&<label className="form-field">Hours played<input name="hours" type="number" step="any" min="0" max="100000" defaultValue={record.hours??''}/></label>}
      {work.type==='comics'&&<label className="form-field">Chapter progress<input name="chapter" type="number" min="0" max="1000000" defaultValue={record.chapter??''}/></label>}
      <details className="utility"><summary>Private release date{release&&' · '+release}</summary>
        <label className="form-field">Release date<input type="date" value={release} onChange={e=>setRelease(e.target.value)}/></label>
        <p className="muted">Add a date you know to My insights. Clear it to remove the reminder.</p>
      </details>
      <label className="check-label"><input type="checkbox" checked={liked} onChange={e=>setLiked(e.target.checked)}/>Like privately</label>
      <p className="muted">{record.visibility==='public'?'Status and rating are public.':'This record is private.'} Diary entries stay unchanged.</p>
      {error && <p role="alert">{error}</p>}
      <div className="editor-actions"><button className="primary" disabled={busy}>Save changes</button><button type="button" className="text-button" onClick={close}>Cancel</button></div>
    </form>
  </Modal>;
}

function EpisodeProgress({record,events}:{record:LibraryRecord;events:DiaryEvent[]}) {
  const ranges=events.filter(e=>e.kind==='episodes'&&e.season===record.season);
  if(!ranges.length)return null;
  const end=Math.max(...ranges.map(e=>e.episodeTo??0));
  const start=Math.max(1,end-11);
  return <section className="episode-progress">
    <h2>Season {record.season} · diary coverage</h2>
    <div>{Array.from({length:end-start+1},(_,i)=>{
      const num=start+i;
      const seen=ranges.some(e=>num>=(e.episodeFrom??0)&&num<=(e.episodeTo??0));
      return <span key={num} aria-label={'Episode '+num+(seen?', logged':', no entry')} data-logged={seen}>{seen?'✓ ':''}{num}</span>;
    })}</div>
  </section>;
}
