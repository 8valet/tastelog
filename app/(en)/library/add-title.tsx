'use client';

import { useMemo, useRef, useState, type ReactNode } from 'react';
import { types, typeNames, mediaByType } from '../../../lib/library/media';
import type { LibraryState, Work } from '../../../lib/library/model';
import { similarWorks } from '../../../lib/library/quick-add';
import { matchesTitle } from '../../../lib/library/text';
import { FieldSelect, FormatField, Icon } from './controls';
import { Cover } from './cover';
import { MusicFields, musicFields } from './music-fields';
import { musicLabels } from '../../../lib/library/music';
import { BookFields, editionFields } from './book-fields';
import { editionText } from '../../../lib/library/books';
import { PhoneQuickAdd } from './phone-quick-add';


export function AddTitle({ state, catalogs, select, startType, saveLater,busy, phone, link, resume }: {
  phone?:boolean; link?:ReactNode; resume?:(work:Work)=>void;
  startType?:Work['type'];saveLater?:(work:Work)=>void;busy?:boolean;
  state: LibraryState; catalogs: Record<Work['type'], boolean>; select: (work: Work) => void;
}) {
  const available = state.preferences?.visibleTypes ?? types;
  const [all,setAll]=useState(!startType);
  const [type, setType] = useState<Work['type']>(startType && available.includes(startType) ? startType : available[0] ?? 'movies');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Work[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [manual, setManual] = useState(false);
  const [pending,setPending] = useState<Work | null>(null);
  const request = useRef(0);
  const saved = useMemo(()=>state.works.filter(w => w.type === type),[state.works,type]);
  const labels = useMemo(()=>musicLabels(state),[state]);
  const mobileSearch = useMemo(()=>{
    if(!phone)return false;
    const ids=new Set(state.records.filter(r=>!r.deletedAt).map(r=>r.workId));
    return state.works.some(w=>ids.has(w.id) && available.includes(w.type));
  },[phone,state.records,state.works,available]);
  const local = mobileSearch ? [] : saved.filter(w => matchesTitle(w, query)).slice(0, 12);
  // Edition lookup is embedded in the book form so a failed search keeps the draft.
  const offline = type === 'books' || type === 'music' || !catalogs[type];
  const manualFirst = offline && !saved.length && !(mobileSearch && all);
  const alternatives=(work:Work)=>similarWorks(state.works,work);
  function confirmEdition(work:Work,fast=false) {
    const same = saved.find(w=>w.id===work.id ||
      (work.provider!=='manual' && w.provider===work.provider && work.providerId===w.providerId) ||
      (work.book?.openLibrary && w.book?.openLibrary?.edition===work.book.openLibrary.edition) ||
      (work.music?.musicBrainz && w.music?.musicBrainz?.entity===work.music.musicBrainz.entity &&
       w.music.musicBrainz.id.toLowerCase()===work.music.musicBrainz.id.toLowerCase()));
    if (same) return select(same);
    if (alternatives(work).length) return setPending(work);
    if(fast&&saveLater&&work.music?.kind!=='artist')return saveLater(work);
    select(work);
  }
  if (pending) return <section>
    <h3>{pending.book?'Check this edition':'Check possible matches'}</h3>
    <p>{pending.title} · {pending.book?editionText(pending):typeNames[pending.type]} {pending.year}</p>
    <p className="muted">A title, alias or ISBN matches your library. Choose an existing item or keep them separate.</p>
    {alternatives(pending)
      .map(w=><button type="button" className="text-button" key={w.id} onClick={()=>select(w)}>{w.title} · {w.book?editionText(w):w.music?labels.describe(w):typeNames[w.type]} {w.year} {w.book?.isbn}</button>)}
    <div className="editor-actions"><button type="button" className="primary" onClick={()=>select(pending)}>{pending.book?'Add as a separate edition':'Add separately'}</button>
      <button type="button" className="secondary" onClick={()=>{ setPending(null); reset(); }}>Cancel</button></div>
  </section>;
  function reset() {
    request.current++;
    setManual(false); setError(''); setResults([]); setSearching(false);
  }
  async function lookup(id?: string) {
    const ticket = ++request.current;
    setSearching(true); setError('');
    try {
      const response = await fetch('/api/library/catalog?' + new URLSearchParams(id ? { type, id } : { type, q: query }));
      const data = await response.json();
      if (ticket !== request.current) return;
      if (!response.ok) throw new Error();
      if (id) confirmEdition(data.work);
      else {
        setResults(data.works);
        if (!data.works.length) setError('No matches. Try a different search or add the title manually.');
      }
    } catch {
      if (ticket === request.current) {
        setError('The catalog is unavailable. You can still add this title privately.');
        setManual(true);
      }
    } finally { if (ticket === request.current) setSearching(false); }
  }
  if (mobileSearch && !manual && !manualFirst) {
    const options:[string,string][]=[['','All categories'],...available.map(t=>[t,typeNames[t]] as [string,string])];
    return <PhoneQuickAdd state={state} category={all?undefined:type} query={query} link={link}
      categoryPicker={<FieldSelect compact label="Category" value={all?'':type} options={options} onChange={value=>{
        setAll(!value);
        if(value)setType(value as Work['type']);
        reset();
      }}/>}
      change={value=>{setQuery(value);reset();}}
      select={item=>{
        request.current++;
        if(resume && state.records.some(r=>r.workId===item.id && r.status==='active' && !r.deletedAt))resume(item);
        else select(item);
      }}
      results={results} searching={searching} error={error}
      search={!all && !offline?()=>void lookup():undefined} catalog={id=>void lookup(id)}
      manual={()=>{reset();setManual(true);}}/>;
  }
  return <>
    <FieldSelect label="Category" value={type} options={available.map(t => [t, typeNames[t]])}
      onChange={v => { setType(v as Work['type']); setAll(false); reset(); if(mobileSearch && manual)setManual(true); }} />
    {error && <p role="status" className="search-hint">{error}</p>}
    {manual || manualFirst ?
      <ManualTitle quick={!!saveLater} busy={!!busy} connected={catalogs[type]} key={type} type={type} query={query} done={confirmEdition}
        back={mobileSearch?()=>{if(manualFirst)setAll(true);reset();}:manualFirst?undefined:reset} /> : <>
        {offline && type!=='books' && type!=='music' && <p className="search-hint">This catalog is not connected yet. Search your saved titles or add one by hand.</p>}
        <form className="catalog-search" onSubmit={e => { e.preventDefault(); if (!offline) void lookup(); }}>
          <label className="form-field">Find a title<input type="search" value={query} onChange={e => { setQuery(e.target.value); reset(); }}
            placeholder="Title or catalog link" minLength={2} maxLength={200} /></label>
          {!offline && <button className="secondary" disabled={searching}>{searching ? 'Searching…' : 'Search catalog'}</button>}
          {offline && <button type="button" className="primary" onClick={() => setManual(true)}>Add manually</button>}
        </form>
        {!offline && <button className="text-button source-link" onClick={() => { reset(); setManual(true); }}>Add manually <Icon name="arrow" /></button>}
        {local.length > 0 && <><h3 className="subheading">Saved titles</h3><div className="search-results">
          {local.map(w => <button className="result" key={w.id} onClick={() => select(w)}><Cover work={w} />
            <span><strong>{w.title}</strong><span>{w.music && labels.describe(w)+' · '}{w.book && editionText(w)+' · '}{w.year || 'Year unknown'} · In your library</span></span><Icon name="arrow" /></button>)}
        </div></>}
        {results.length > 0 && <><h3 className="subheading">Catalog matches</h3><div className="search-results">
          {results.map(w => <button className="result" key={w.id} disabled={searching} onClick={() => lookup(w.providerId)}><Cover work={w} />
            <span><strong>{w.title}</strong><span>{w.year || 'Year unknown'} · {w.provider.toUpperCase()}</span></span></button>)}
        </div></>}
      </>}
    {link}
  </>;
}

function ManualTitle({ type, done, back, query, connected,quick,busy }: { quick:boolean;busy:boolean;connected:boolean; query: string; type: Work['type']; done: (w: Work,fast:boolean) => void; back?: () => void }) {
  const [error,setError]=useState('');
  const [id] = useState(() => `manual:${crypto.randomUUID()}`), [format, setFormat] = useState('Manga');
  return <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); let edition;
    try { edition = type==='books' ? editionFields(f) : type==='music' ? musicFields(f) : {}; }
    catch { setError(type==='music' ? 'Check credits and tracks. Use one name or track per line.' : 'Check the ISBN, edition details and author names. Use one name per line.'); return; }
    done({ id, type, ...edition, title: String(f.get('title')).trim(), ...(type === 'comics' && format ? { format } : {}), year: f.get('year') ? Number(f.get('year')) : null, poster: String(f.get('poster') || ''), genres: String(f.get('genres') || '').split(',').map(g => g.trim()).filter(Boolean), episodes: f.get('episodes') ? Number(f.get('episodes')) : null, seasons: null, summary: '', provider: 'manual', providerId: '', sourceUrl: '' },(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='later'); }}>
    <h3 className="subheading">Add manually</h3>{type === 'comics' && <FormatField value={format} onChange={setFormat} />}<label className="form-field">Title<input name="title" placeholder="Title or catalog link" defaultValue={query} required maxLength={500} /></label>{type==='music' && <MusicFields connected={connected} />}{type==='books' && <BookFields connected={connected} />}{error && <p role="alert">{error}</p>}<label className="form-field">Release year (optional)<input name="year" type="number" min="1800" max="2200" /></label><label className="form-field">Cover URL (optional)<input name="poster" type="url" pattern="https://.*" maxLength={1500} placeholder="https://…" /></label><label className="form-field">Genres (optional)<input name="genres" maxLength={1000} placeholder="Drama, Romance" /></label>{mediaByType[type].episodic && <label className="form-field">Episode total (optional)<input name="episodes" type="number" min="1" max="100000" /></label>}<div className="form-bottom">{back && <button type="button" className="text-button" onClick={back}>Back to search</button>}<button className="primary" disabled={busy}>Continue</button>{quick&&type!=='music'&&<button type="submit" value="later" className="secondary" disabled={busy}>Save privately for later</button>}</div>
  </form>;
}
