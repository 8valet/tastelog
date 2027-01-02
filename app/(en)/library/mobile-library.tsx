'use client';

import { useId, useRef, useState, useSyncExternalStore } from 'react';

import { measure, positionText } from '../../../lib/library/books';
import { mediaType, statusFilterOptions, typeNames, type MediaType } from '../../../lib/library/media';
import type { LibraryRecord, Work } from '../../../lib/library/model';
import { Icon, Modal, Stars } from './controls';
import { Cover } from './cover';

const viewport = '(max-width: 760px)';
const preference = 'tastelog.mobile.collection';
function subscribe(notify: () => void) {
  const media = window.matchMedia(viewport);
  media.addEventListener('change', notify);
  window.addEventListener('storage', notify);
  window.addEventListener(preference, notify);
  return () => {
    media.removeEventListener('change', notify);
    window.removeEventListener('storage', notify);
    window.removeEventListener(preference, notify);
  };
}
function layout() {
  if (!window.matchMedia(viewport).matches) return 'desktop';
  try { return localStorage.getItem(preference) === 'list' ? 'list' : 'grid'; }
  catch { return 'grid'; }
}
export function useMobileLayout(initialPhone=false) {
  const saved = useSyncExternalStore(subscribe, layout, () => initialPhone?'grid':'desktop');
  const [temporary, setTemporary] = useState<string>();
  return {
    mobile: saved !== 'desktop',
    list: saved !== 'desktop' && (temporary ?? saved) === 'list',
    remember(list: boolean) {
      const value = list ? 'list' : 'grid';
      try {
        localStorage.setItem(preference, value);
        window.dispatchEvent(new Event(preference));
        setTemporary(undefined);
      } catch { setTemporary(value); }
    },
  };
}

const paths = {
  overview: 'M3 10 12 3 21 10V21H15V14H9V21H3Z',
  collection: 'M4 4V20M9 4V20M14 5L20 19',
  diary: 'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
  lists: 'M8 6H21M8 12H21M8 18H21M3 6H3.1M3 12H3.1M3 18H3.1',
  movies: 'M5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19V5Q3 3 5 3M7 3V21M17 3V21M3 8H7M17 8H21M3 12H21M3 16H7M17 16H21',
  tv: 'M4 4H20Q22 4 22 6V15Q22 17 20 17H4Q2 17 2 15V6Q2 4 4 4M8 21H16',
  anime: 'M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4M19 2V8M16 5H22',
  games: 'M8 6H16Q20 6 21 12L22 18Q22 22 18 19L15 16H9L6 19Q2 22 2 18L3 12Q4 6 8 6M6 11H10M8 9V13M16 12H16.1M18 10H18.1',
  comics: 'M3 3H21V21H3ZM3 12H21M12 12V21M12 3L9 12',
  books: 'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
  music: 'M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0V5L21 2V15a3 3 0 1 1-6 0a3 3 0 1 1 6 0M9 10L21 7',
  favorites: 'M12 21L4 13C-2 6 6 0 12 6C18 0 26 6 20 13Z',
  search: 'M18 10.5A7.5 7.5 0 1 1 3 10.5A7.5 7.5 0 0 1 18 10.5M16 16L21 21',
  filters: 'M3 7H7M11 7H21M3 17H13M17 17H21M11 7A2 2 0 1 1 7 7A2 2 0 0 1 11 7M17 17A2 2 0 1 1 13 17A2 2 0 0 1 17 17',
};
export function PhoneIcon({ name }: { name: keyof typeof paths }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
}

type Navigate = (key: string, value: string) => void;
export type PhoneLibrary = {
  records: LibraryRecord[];
  byId: ReadonlyMap<string,Work>;
  open: (work:Work)=>void;
};

function CategorySheet({library, categories, active, select, close, customize, pick}:{
  library?:PhoneLibrary; categories:MediaType[]; active?:MediaType; select:(type:string)=>void;
  close:()=>void; customize?:()=>void; pick?:()=>void;
}) {
  const [showFavorites,setFavorites]=useState(false);
  const [limit,showMore]=useState(12);
  const trigger=useRef<HTMLButtonElement>(null);
  const counts=new Map<string,number>();
  const favorites:Work[]=[];
  // Every status counts. Use the enabled records from Home, never a page of filtered results.
  if(library){
    counts.set('',library.records.length);
    const ranked:LibraryRecord[]=[];
    for(const record of library.records){
      const work=library.byId.get(record.workId);
      if(!work)continue;
      counts.set(work.type,(counts.get(work.type)??0)+1);
      if(record.favorite!=null)ranked.push(record);
    }
    ranked.sort((a,b)=>a.favorite!-b.favorite!);
    for(const record of ranked)favorites.push(library.byId.get(record.workId)!);
  }
  const prefix=useId();
  const badge=(key:string,count:number)=><>
    <small aria-hidden="true">{count}</small>
    <span hidden id={prefix+key}>{count}{count===1?' saved title':' saved titles'}</span>
  </>;
  return <Modal title={showFavorites?'Favorites':'Choose category'} close={close}>
    {showFavorites && library ? <>
      <button className="text-button phone-back" type="button" autoFocus onClick={()=>{
        setFavorites(false);
        requestAnimationFrame(()=>trigger.current?.focus());
      }}>Back to categories</button>
      <div className="quick-group">
        {favorites.slice(0,limit).map(work=><button key={work.id} type="button" className="quick-result" onClick={()=>{close();library.open(work);}}>
          <Cover work={work}/>
          <span><strong dir="auto">{work.title}</strong> <small>{[typeNames[work.type],work.year].filter(Boolean).join(' · ')}</small></span>
          <Icon name="chevron"/>
        </button>)}
        {favorites.length>limit && <button type="button" className="text-button quick-more" onClick={()=>showMore(limit+12)}>Show more favorites</button>}
      </div>
    </> : <>
      <div className={'phone-options'+(library?' phone-counts':'')}>
        {(['', ...categories] as const).map(t => <button key={t} type="button" aria-pressed={(active ?? '')===t}
          aria-describedby={library?prefix+t:undefined} onClick={()=>select(t)}>
          {library && <PhoneIcon name={t||'collection'}/>}
          {t ? typeNames[t] : 'All titles'}
          {library && badge(t,counts.get(t)??0)}
          {(active ?? '')===t && <Icon name="check"/>}
        </button>)}
        {favorites.length>0 && <button type="button" ref={trigger} aria-describedby={prefix+'favorites'}
          onClick={()=>setFavorites(true)}>
          <PhoneIcon name="favorites"/>Favorites{badge('favorites',favorites.length)}<Icon name="chevron"/>
        </button>}
      </div>
      {customize && <button type="button" className="phone-more" onClick={() => { close(); requestAnimationFrame(customize); }}>Customize library</button>}
      {pick && <button className="secondary" onClick={() => { close(); requestAnimationFrame(pick); }}>Pick for me</button>}
    </>}
  </Modal>;
}
export function MobileToolbar({ library, globalSearch, customize, categories, filters, navigate, showFilters, trigger, pick, quickStatus }: {
  library?:PhoneLibrary;
  quickStatus?:string;
  categories: MediaType[]; filters: Record<string,string>; navigate: Navigate;
  globalSearch:()=>void; customize?: () => void; pick?: () => void; showFilters: () => void; trigger: React.RefObject<HTMLButtonElement | null>;
}) {
  const [choosing, setChoosing] = useState(false);
  const [searching, setSearching] = useState(false);
  const category = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLButtonElement>(null);
  const type = mediaType(filters.type);
  const label = type ? typeNames[type] : 'All titles';
  const endSearch = () => { setSearching(false); requestAnimationFrame(() => search.current?.focus()); };
  const close = () => { setChoosing(false); requestAnimationFrame(() => category.current?.focus()); };
  return <>
    {searching&&<h1 className="sr-only">{label}</h1>}
    <div className="phone-toolbar">
      {searching ? <form onSubmit={e => {
        e.preventDefault();
        navigate('q', String(new FormData(e.currentTarget).get('q') ?? '').trim());
        endSearch();
      }} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); endSearch(); } }}>
        <input type="search" name="q" autoFocus aria-label="Search saved titles" defaultValue={filters.q}
          placeholder={type === 'books' ? 'Title or author' : 'Search your collection'} maxLength={200} />
        <button aria-label="Search"><PhoneIcon name="search" /></button>
        <button type="button" aria-label="Cancel search" onClick={endSearch}><Icon name="close" /></button>
      </form> : <>
        <h1><button className="phone-category" ref={category} aria-haspopup="dialog" onClick={() => setChoosing(true)}>
          {label}<Icon name="chevron" />
        </button></h1>
        <button ref={search} aria-label="Search" onClick={() => setSearching(true)}><PhoneIcon name="search" /></button>
        <button ref={trigger} aria-label="Filters" aria-haspopup="dialog" onClick={showFilters}>
          <PhoneIcon name="filters" />
        </button>
      </>}
    </div>
    {quickStatus && !searching && <div className="status-segments" role="group" aria-label="Quick status">
      {([['all','All'],['active','In progress'],['backlog','Up next']] as const).map(([key,name])=>
        <button key={key} type="button" aria-pressed={quickStatus===key}
          onClick={()=>{ if (quickStatus!==key) navigate('status',key); }}>{name}</button>)}
    </div>}
    {searching&&<button className="text-button" onClick={globalSearch}>Search all categories <Icon name="arrow"/></button>}
    {choosing && <CategorySheet library={library} categories={categories} active={type} close={close}
      customize={customize} pick={pick} select={t=>{navigate('type',t); close();}}/>}
  </>;
}

export function MobileDisclosure({ enabled, title, children }: {
  enabled: boolean; title: string; children: React.ReactNode;
}) {
  return enabled ? <details className="phone-disclosure"><summary>{title}<Icon name="chevron" /></summary>{children}</details> : children;
}

export function MobileCaption({ work, record, list = false }: { work: Work; record?: LibraryRecord; list?: boolean }) {
  if (!record || work.music?.kind==='artist' && record.rating == null) return null;
  const position = record.status === 'active' && work.book ? record.reading?.position : null;
  const total = position && measure(work).total;
  const status = statusFilterOptions(work.type).find(([id]) => id === record.status)?.[1];
  return <span className="phone-caption">
    {position ? positionText(work, record.reading) : (record.status === 'completed' || work.music?.kind==='artist') && record.rating != null
      ? <Stars rating={record.rating} /> : status}
    {list && position && total && <progress aria-label="Reading progress" value={position.value} max={total} />}
  </span>;
}

import {TitleButton} from './library-navigation';
export function MobileRow({ work, record, open, actions, musicText }: { actions?:()=>void;musicText:string; work: Work; record?: LibraryRecord; open: () => void }) {
  const subtitle = work.music ? [musicText,work.year] : work.book ? [work.book.authors.join(', '),work.format,work.book.edition] :
    [typeNames[work.type],work.format,work.year];
  return <TitleButton actions={actions} className="collection-row phone-row" data-work-id={work.id} onClick={open}>
    <Cover work={work} />
    <span><strong dir="auto">{work.title}</strong>
      <span className="phone-byline">{subtitle.filter(Boolean).join(' · ')}</span>
      <MobileCaption work={work} record={record} list />
    </span>
    <Icon name="chevron" />
  </TitleButton>;
}
