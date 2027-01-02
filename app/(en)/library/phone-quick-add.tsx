import {useMemo, useState, type ReactNode} from 'react';
import {titleSearch} from '../../../lib/library/text';
import {mediaByType, typeNames} from '../../../lib/library/media';
import type {LibraryState, Work} from '../../../lib/library/model';
import {Cover} from './cover';
import {Icon} from './controls';

export function PhoneQuickAdd({state, category, categoryPicker, query, change, manual, select, link,
  search, searching, results, error, catalog}:{
  state:LibraryState; category?:Work['type']; categoryPicker:ReactNode; query:string;
  change:(v:string)=>void; manual:()=>void; select:(work:Work)=>void; link:ReactNode;
  search?:()=>void; searching:boolean; results:Work[]; error:string; catalog:(id:string)=>void;
}) {
  const [limit,show]=useState(12);
  // Only index saved, visible records. Typing here never sends titles to a provider.
  const saved=useMemo(()=>{
    const records=new Map(state.records.filter(r=>!r.deletedAt).map(r=>[r.workId,r]));
    const works=state.works.filter(work=>records.has(work.id) && (!category || work.type===category) &&
      (!state.preferences || state.preferences.visibleTypes.includes(work.type)));
    const recent=works.slice().sort((a,b)=>records.get(b.id)!.updatedAt.localeCompare(records.get(a.id)!.updatedAt));
    const keep=works.filter(w=>records.get(w.id)!.status==='active').slice(0,4);
    const other=recent.filter(w=>!keep.includes(w));
    const planned=other.filter(w=>records.get(w.id)!.status==='backlog');
    const rest=other.filter(w=>records.get(w.id)!.status!=='backlog');
    return {records, search:titleSearch(recent), keep, planned, rest};
  },[state,category]);

  const term=query.trim();
  const matches=term?saved.search(term):[];
  const available=term?matches.length:saved.keep.length+saved.planned.length+saved.rest.length;
  function group(label:string,works:Work[],remote=false) {
    if(!works.length)return null;
    return <section className="quick-group" aria-label={label}>
      <h3>{label}</h3>
      {works.map(w=>{
        const record=saved.records.get(w.id);
        const creator=w.book?.authors.join(', ')||w.music?.credits.join(', ');
        const context=[creator,w.book?.edition || w.music?.edition || w.music?.release,typeNames[w.type],w.year,
          record && term && mediaByType[w.type].labels[record.status]].filter(Boolean).join(' · ');
        return <button type="button" key={w.id} className="quick-result" disabled={remote && searching}
          onClick={()=>remote?catalog(w.providerId):select(w)}>
          <Cover work={w}/>
          <span><strong dir="auto">{w.title}</strong>{' '}<small dir="auto">{context}</small></span>
          <Icon name="chevron"/>
        </button>;
      })}
    </section>;
  }
  return <div className="phone-quick-add">
    <div className="quick-query">
      <label className="quick-search"><Icon name="search"/>
        <input type="search" aria-label="Find a title" placeholder="Title, artist, author or link" maxLength={200}
          value={query} onChange={e=>{show(12);change(e.target.value);}}/>
      </label>
      {link}
    </div>
    <div className="quick-sources">
      {categoryPicker}
      <button type="button" className="quick-manual" onClick={manual}><Icon name="plus"/>Add manually</button>
    </div>
    {search && <button type="button" className="secondary quick-catalog" disabled={searching || term.length<2} onClick={search}>
      {searching?'Searching…':'Search catalog'}
    </button>}
    {error && <p role="status" className="search-hint">{error}</p>}
    {group('Catalog matches',results,true)}
    {term?<><p role="status" className={available?'sr-only':'muted'}>{available?
      available+(available===1?' match':' matches'):'No saved titles match this search.'}</p>
      {group('Saved titles',matches.slice(0,limit))}</>:<>
      {group('Keep going',saved.keep)}
      {group('Up next',saved.planned.slice(0,limit-saved.keep.length))}
      {group('Recently updated',saved.rest.slice(0,Math.max(0,limit-saved.keep.length-saved.planned.length)))}
    </>}
    {available>limit && <button type="button" className="text-button quick-more" onClick={()=>show(limit+12)}>Show more titles</button>}
  </div>;
}

export function SessionMinutes({phone}:{phone:boolean}){
  const [minutes,set]=useState('');
  return <>
    <label className="form-field">Session minutes<input type="number" inputMode="numeric" name="minutes"
      value={minutes} onChange={e=>set(e.target.value)} required min={1} max={1440}/></label>
    {phone && <div className="session-presets" role="group" aria-label="Session duration">
      {[15,30,60].map(n=><button key={n} type="button" aria-pressed={minutes===String(n)}
        onClick={()=>set(String(n))}>{n} min</button>)}
    </div>}
  </>;
}
