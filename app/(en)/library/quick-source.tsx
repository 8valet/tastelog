import { useState } from 'react';
import { type Work, type LibraryState, workSchema } from '../../../lib/library/model';
import { typeNames } from '../../../lib/library/media';
import { matchesHint, parseQuickLink, similarWorks, type QuickHint } from '../../../lib/library/quick-add';
import { musicLabel } from '../../../lib/library/music';
import { editionText } from '../../../lib/library/books';

export function PasteLink({choose,compact=false}:{choose:(hint:QuickHint)=>void;compact?:boolean}) {
  const [error,setError]=useState(false);
  return <details className="review-options">
    <summary title="Quick Add from a link">
      {compact && <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 15L15 9M10 7L13 4A5 5 0 0 1 20 11L17 14M14 17L11 20A5 5 0 0 1 4 13L7 10"/></svg>}
      <span>Quick Add from a link</span>
    </summary>
    <form onSubmit={e=>{
      e.preventDefault();
      const hint=parseQuickLink(new URLSearchParams({quickAdd:String(new FormData(e.currentTarget).get('link')).trim()}));
      if (hint) choose(hint);
      else setError(true);
    }}>
      <label className="form-field">Catalog link<input name="link" type="url" required maxLength={1500} placeholder="https://…" /></label>
      <p className="muted">Paste a Harbor or Stremio detail link, or a link from TMDB, MyAnimeList, Open Library editions or MusicBrainz. Leave out stream links and account tokens.</p>
      {error && <p role="alert">Unsupported link. Use a direct catalog link without tracking parameters.</p>}
      <button className="secondary">Preview title</button>
    </form>
  </details>;
}

type Props={hint:QuickHint;state:LibraryState;choose:(work:Work)=>void;back:()=>void;connected:boolean;changeType:(type:QuickHint["type"])=>void};
export function QuickSource({hint,state,choose,back,connected,changeType}:Props) {
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const [pending,setPending]=useState<Work>();
  const {type,provider,externalId,entity}=hint;
  const existing=state.works.filter(w=>matchesHint(w,hint));
  const similar=pending ? similarWorks(state.works,pending) : [];
  const accept=(w:Work)=>{
    const same=state.works.find(item=>item.id===w.id);
    if(same)choose(same);
    else if (similarWorks(state.works,w).length) setPending(w);
    else choose(w);
  };
  const lookup=async()=>{
    setLoading(true);setError('');
    try {
      const response=await fetch('/api/library/catalog?'+new URLSearchParams({type,id:externalId}));
      const result=workSchema.safeParse((await response.json()).work);
      if (!response.ok || !result.success || !matchesHint(result.data,hint)) throw new Error();
      accept(result.data);
    } catch {setError('Could not verify that ID. Check the catalog or enter the title yourself.');}
    finally {setLoading(false);}
  };
  const record=existing.length===1?state.records.find(r=>r.workId===existing[0].id):null;
  return <section>
    <p className="muted">{typeNames[type]} · {provider.toUpperCase()} · {externalId}</p>
    {provider==='imdb' && (type==='tv'||type==='anime') && !pending &&
      <button type="button" disabled={loading} className="text-button" onClick={()=>changeType(type==='tv'?'anime':'tv')}>
        {type==='tv'?'Add as anime':'Add as TV show'}
      </button>}
    {hint.episode && <p>Season {hint.season} · Episode {hint.episode} · Review before logging</p>}
    {existing.length || pending ? <>
      <h3>{pending?'Check possible matches':'Already in your library'}</h3>
      {record && <p>{record.deletedAt?'Recently removed':'Current status · '+record.status}</p>}
      {(pending?similar:existing).map(w=><button key={w.id} className="secondary quick-match" onClick={()=>choose(w)}>
        {w.title} · {typeNames[w.type]} {w.year} {w.music?musicLabel(w):w.book?editionText(w):w.providerId}
      </button>)}
      {pending && <button className="primary" onClick={()=>choose(pending)}>Add {pending.title} separately</button>}
    </> : <form onSubmit={e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      const kind=entity==='artist'?'artist':entity==='recording'?'track':'album';
      const segment={movies:'movie',tv:'tv',anime:'anime',comics:'manga',games:'game',music:entity,books:'edition'}[type];
      const manual=type==='music'||type==='books'||provider==='imdb';
      const parsed=workSchema.safeParse({
        id:provider==='imdb'?'manual:imdb:'+type+':'+externalId:manual?'manual:'+crypto.randomUUID():[provider,segment,externalId].join(':'), type,
        provider:manual?'manual':provider,providerId:manual?'':externalId, title:data.get('title'),
        year:data.get('year')?Number(data.get('year')):null,poster:hint.artwork??'',genres:[],summary:'',sourceUrl:provider==='imdb'?'https://www.imdb.com/title/'+externalId+'/':'',episodes:null,seasons:null,
        ...(type==='books' && {format:data.get('format'),book:{authors:[data.get('author')],openLibrary:{work:data.get('work'),edition:externalId}}}),
        ...(type==='music' && {music:{kind,credits:kind==='artist'?[]:[data.get('artist')],musicBrainz:{entity,id:externalId}}}),
      });
      if (!parsed.success) return setError('Check the title and catalog details.');
      accept(parsed.data);
    }}>
      <p>Check the title and ID before saving. Details supplied by a link are unverified.</p>
      {connected && !(provider==='imdb' && type==='anime') && type!=='books' && type!=='music' && <button type="button" disabled={loading} className="secondary" onClick={lookup}>{provider==='imdb'?'Find title with TMDB':'Look up catalog details'}</button>}
      <label className="form-field">Title<input name="title" required maxLength={500} defaultValue={hint.title} /></label>
      <label className="form-field">Release year (optional)<input name="year" type="number" min={1800} max={2200} defaultValue={hint.year} /></label>
      {type==='music' && entity!=='artist' && <label className="form-field">Artist<input name="artist" required maxLength={300} /></label>}
      {type==='books' && <>
        <label className="form-field">Author<input name="author" required maxLength={200} /></label>
        <label className="form-field">Open Library work ID<input name="work" required pattern="OL[0-9]{1,14}W" placeholder="OL123W" /></label>
        <label className="form-field">Format<select name="format"><option>Print</option><option>Ebook</option><option>Audiobook</option></select></label>
      </>}
      {error && <p role="alert">{error}</p>}
      <button disabled={loading} className="primary">Continue</button>
    </form>}
    <button type="button" disabled={loading} className="text-button source-link" onClick={back}>Choose another title</button>
  </section>;
}
