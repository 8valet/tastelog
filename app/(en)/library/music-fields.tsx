import type { MusicMatch } from '../../../lib/library/catalog-music';
import type { MusicLink } from '../../../lib/library/music';
import { useState } from 'react';
import { FieldSelect } from './controls';
import type { EditorProps } from './library-settings';
import { formats, musicSchema, listeningMonth } from '../../../lib/library/music';
import type { Work, LibraryRecord, LibraryState } from '../../../lib/library/model';

export function musicFields(data:FormData) {
  const field = (name:string) => String(data.get(name) ?? '').trim();
  const lines = (name:string) => field(name).split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  return { music:musicSchema.parse({
    ...(field('mbId') && { musicBrainz:{entity:field('mbEntity'),id:field('mbId'),...(field('mbGroup') && {group:field('mbGroup')})} }),
    kind:field('musicKind'), ...(field('release') && {release:field('release')}), credits:lines('credits'),
    ...(field('edition') && { edition:field('edition') }),
    ...(field('tracks') && { tracks:lines('tracks') }),
  }) };
}

export function MusicFields({source,connected}:{source?:Work;connected:boolean}) {
  const music = source?.music;
  const [kind,setKind]=useState<string>(music?.kind ?? 'album');
  return <>
    {!source && <FieldSelect label="Music type" value={kind} options={[['album','Album'],['artist','Artist'],['track','Track']]} onChange={setKind} />}
    <input name="musicKind" value={kind} type="hidden" />
    <MusicLookup key={kind} kind={kind} source={source} connected={connected} />
    {kind==='artist' ? <p className="muted">Enter the artist’s name as the title. Saving an artist adds no albums or listens.</p> :
    <label className="form-field">Artist credits · one per line<textarea name="credits" required rows={2} defaultValue={music?.credits.join('\n')} /></label>}
    {kind==='track' && <label className="form-field">Release title (optional)<input name="release" maxLength={300} defaultValue={music?.release} /></label>}
    {kind==='album' && <><label className="form-field">Edition<input name="edition" maxLength={300} defaultValue={music?.edition} /></label>
    <label className="form-field">Track list · one title per line<textarea name="tracks" rows={4} defaultValue={music?.tracks?.join('\n')} /></label></>}
  </>;
}

export function Ownership({record}:{record?:LibraryRecord}) {
  return <fieldset className="music-formats"><legend>My formats · private</legend>
    {formats.map(name=><label className="check-label" key={name}><input type="checkbox" name="owned" value={name}
      defaultChecked={record?.ownedFormats?.includes(name)} />{name}</label>)}
  </fieldset>;
}

export function formatPatch(work:Work, form:HTMLFormElement) {
  if (work.music?.kind !== 'album') return {};
  const values = new FormData(form).getAll('owned');
  return {ownedFormats:formats.filter(name=>values.includes(name))};
}

export function AlbumTracks({work,owner,save,busy,nextFavorite,linked}:EditorProps & {
  work:Work; owner:boolean; nextFavorite:number; linked:Work[];
}) {
  const [chosen,setChosen] = useState<number>();
  const [error,setError] = useState('');
  const [id,setId] = useState('');
  if (!work.music?.tracks?.length) return null;
  const credits = work.music.credits;
  return <section className="album-tracks"><h3>Track list</h3>
    <ol>{work.music.tracks.map((title,i)=><li key={i}>
      <div><span>{title}</span>{owner && (linked.some(t=>t.title===title)
        ? <span className="muted">Saved</span>
        : <button className="text-button" aria-label={'Save track '+title} onClick={()=>{
          setChosen(i); setError(''); setId('manual:'+crypto.randomUUID());
        }}>Save track</button>)}</div>
      {owner && chosen===i && <form onSubmit={async e=>{
        e.preventDefault();
        const credits=String(new FormData(e.currentTarget).get('credits')).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
        const parsed=musicSchema.safeParse({kind:'track',credits});
        if (!parsed.success) return setError('Use one artist name per line, up to 40 credits.');
        const track:Work={id,title,type:'music',music:parsed.data,year:null,genres:[],poster:'',summary:'',
          episodes:null,seasons:null,provider:'manual',providerId:'',sourceUrl:''};
        if (await save({op:'save',work:track,patch:{favorite:nextFavorite,albumId:work.id}},'Track saved privately.')) setChosen(undefined);
      }}>
        <label className="form-field">Track artists<textarea name="credits" required defaultValue={credits.join('\n')}/></label>
        <p className="muted">Saves just this track privately. The album link stays private.</p>
        {error && <p role="alert">{error}</p>}
        <div className="editor-actions"><button className="primary" disabled={busy}>Favorite track</button>
          <button type="button" className="secondary" onClick={()=>setChosen(undefined)}>Cancel</button></div>
      </form>}
    </li>)}</ol>
  </section>;
}

export function ListeningMonth({state,open,describe}:{describe:(work:Work)=>string;state:LibraryState;open:(work:Work)=>void}) {
  const [month,setMonth]=useState(()=>{
    const latest=state.events.filter(e=>!e.deletedAt && e.kind==='listen' && e.date).map(e=>e.date!).sort().at(-1);
    const now=new Date();
    return latest?.slice(0,7) ?? now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
  });
  const {albums,tracks,titles,top}=listeningMonth(state,month);
  const label=(n:number,text:string)=>n+' '+text+(n===1?'':'s');
  return <details className="category-insights"><summary>Listening by month</summary>
    <label className="form-field">Listening month<input type="month" value={month} onChange={e=>setMonth(e.target.value)} /></label>
    <p role="status">{label(albums,'album play')} · {label(tracks,'track play')} · {label(titles,'distinct title')}</p>
    {top.map(([work,count])=><button className="music-count" key={work.id} onClick={()=>open(work)}>
      <span>{work.title}<small>{describe(work)}</small></span><span>{label(count,'play')}</span>
    </button>)}
    <p className="muted">Only dated listens count. Playing a track doesn’t count as an album play.</p>
  </details>;
}

function MusicLookup({kind,source,connected}:{kind:string;source?:Work;connected:boolean}) {
  const [entity,setEntity]=useState(kind==='album'?'release':kind==='track'?'recording':'artist');
  const [query,setQuery]=useState(source?.title ?? '');
  const [link,setLink]=useState<MusicLink | undefined>(source?.music?.musicBrainz);
  const [matches,setMatches]=useState<MusicMatch[]>([]);
  const [selected,select]=useState<MusicMatch>();
  const [loading,setLoading]=useState(false);
  const [message,setMessage]=useState('');
  function reset(){setMatches([]);select(undefined);setMessage('');}
  async function search(){
    reset();setLoading(true);
    try {
      const response=await fetch('/api/library/music?'+new URLSearchParams({entity,q:query}));
      const data=await response.json();
      if (!response.ok) return setMessage(data.error);
      setMatches(data.matches);
      if (!data.matches.length) setMessage('No matches. You can still add your own details.');
    } catch {setMessage('Search unavailable. Try again later.');}
    finally {setLoading(false);}
  }
  function confirm(form:HTMLFormElement,match:MusicMatch) {
    for (const [key,value] of Object.entries({title:match.title, credits:match.credits.join('\n'),year:match.date?.slice(0,4)})) {
      const input=form.elements.namedItem(key) as HTMLInputElement|null;
      if (input && !input.value.trim() && value) input.value=value;
    }
    reset();setLink(match.link);
  }
  return <>
    {connected && <details className="review-options"><summary>Look up on MusicBrainz</summary>
      <p className="muted">MusicBrainz receives your search and the server contact email.</p>
      <fieldset disabled={loading} className="music-search">
        {kind==='album' && <FieldSelect label="Find" value={entity} options={[['release','Specific release'],['release-group','Release group']]}
          onChange={v=>{reset();setEntity(v);}} />}
        <label className="form-field">MusicBrainz search<input type="search" value={query} maxLength={200}
          onChange={e=>{reset();setQuery(e.target.value);}}
          onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(query.trim().length>=2)void search();}}}/></label>
        <button type="button" className="secondary" disabled={query.trim().length<2} onClick={search}>{loading?'Searching…':'Search MusicBrainz'}</button>
      </fieldset>
      {message && <p role="status">{message}</p>}
      {matches.map(m=><button key={m.link.id} type="button" className="music-match edition-option" aria-pressed={selected===m}
        onClick={()=>select(m)}>{[m.title,...m.credits,m.date,m.country,m.link.id.slice(0,8)].filter(Boolean).join(' · ')}</button>)}
      {selected && <div className="restore-review">
        <a className="source-link" href={'https://musicbrainz.org/'+selected.link.entity+'/'+selected.link.id} target="_blank" rel="noreferrer">Check {selected.link.entity} on MusicBrainz</a>
        <p>Check the credits before linking. Only blank fields will be filled.</p>
        <button type="button" className="secondary" onClick={e=>confirm(e.currentTarget.form!,selected)}>Confirm metadata</button>
      </div>}
    </details>}
    {link && <><input type="hidden" name="mbId" value={link.id}/><input type="hidden" name="mbEntity" value={link.entity}/>
      <input type="hidden" name="mbGroup" value={link.group ?? ''}/>
      <button type="button" className="text-button" onClick={()=>setLink(undefined)}>Remove MusicBrainz link · {link.entity} {link.id.slice(0,8)}</button></>}
  </>;
}
