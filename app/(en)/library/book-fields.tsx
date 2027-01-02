import { useState } from 'react';
import { bookFormats, bookFormat, bookSchema, measure, positionText, readingStats, validReading,
  type Reading, type BookFormat } from '../../../lib/library/books';
import type { LibraryState, Work } from '../../../lib/library/model';
import type { EditorProps } from './library-settings';
import { FieldSelect } from './controls';
import type { EditionMatch } from '../../../lib/library/catalog-books';

export function editionFields(data: FormData, source?: Work) {
  const text = (key:string) => String(data.get(key) ?? '').trim();
  const format = bookFormat.parse(text('bookFormat'));
  const book = bookSchema.parse({
    authors:text('authors').split(/\r?\n/).map(v=>v.trim()).filter(Boolean),
    ...(text('publisher') && {publisher:text('publisher')}),
    ...(text('edition') && {edition:text('edition')}),
    ...(text('isbn') && {isbn:text('isbn')}),
    ...(text('pages') && {pages:Number(text('pages'))}),
    ...(text('seconds') && {seconds:Number(text('seconds'))}),
    ...(text('olEdition') ? {openLibrary:{work:text('olWork'),edition:text('olEdition')}} :
      source?.book?.openLibrary && !data.has('unlink') ? {openLibrary:source.book.openLibrary} : {}),
  });
  return {book,format};
}

export function BookFields({source,connected}:{source?:Work;connected:boolean}) {
  const [format,setFormat] = useState<BookFormat>(source?.format as BookFormat ?? 'Print');
  const book=source?.book;
  return <>
    {connected && <EditionLookup source={source}/>}
    {book?.openLibrary && <label className="check-label"><input type="checkbox" name="unlink"/>Remove link to {book.openLibrary.edition}</label>}
    <FieldSelect label="Format" value={format} options={bookFormats.map(v=>[v,v])} onChange={v=>setFormat(bookFormat.parse(v))} />
    <input name="bookFormat" type="hidden" value={format} />
    <label className="form-field">Authors · one per line<textarea name="authors" rows={2} defaultValue={book?.authors.join('\n')} maxLength={8040}/></label>
    <div className="tracking-fields">
      <label className="form-field">Edition label<input name="edition" placeholder="Paperback, 2nd edition…" maxLength={200} defaultValue={book?.edition}/></label>
      <label className="form-field">Publisher<input name="publisher" maxLength={200} defaultValue={book?.publisher}/></label>
      <label className="form-field">ISBN (optional)<input name="isbn" maxLength={40} defaultValue={book?.isbn}/></label>
      {format==='Audiobook'
        ? <label className="form-field" key="audio">Duration in seconds (optional)<input name="seconds" type="number" min={1} max={100000000} defaultValue={book?.seconds}/></label>
        : <label className="form-field" key="text">Pages (optional)<input name="pages" type="number" min={1} max={1000000} defaultValue={book?.pages}/></label>}
    </div>
  </>;
}

function EditionLookup({source}:{source?:Work}) {
  const [query,setQuery]=useState(source?.title ?? '');
  const [options,setOptions]=useState<EditionMatch[]>([]);
  const [match,setMatch]=useState<EditionMatch>();
  const [linked,setLinked]=useState<EditionMatch['openLibrary']>();
  const [loading,setLoading]=useState(false);
  const [notice,setNotice]=useState('');
  const [original,setOriginal]=useState('');
  async function search(){
    setLoading(true); setNotice(''); setOptions([]); setMatch(undefined);
    try {
      const response=await fetch('/api/library/catalog?'+new URLSearchParams({type:'books',q:query}));
      if (!response.ok) throw new Error();
      const data=await response.json();
      setOptions(data.editions);
      if (!data.editions.length) setNotice('No editions found. You can enter every field by hand.');
    } catch { setNotice('Open Library is unavailable. Your draft is still here.'); }
    finally {setLoading(false);}
  }
  function compare(form:HTMLFormElement,option:EditionMatch) {
    const values=new FormData(form);
    setOriginal(['title','authors','edition','isbn','publisher'].map(key=>values.get(key)).filter(Boolean).join(' · '));
    setMatch(option);
  }
  return <details className="review-options edition-lookup"><summary>Look up an edition on Open Library</summary>
    <p className="muted">Open Library receives your search and this server’s configured contact email.</p>
    <label className="form-field">Title, author or ISBN<input type="search" maxLength={200} disabled={loading} value={query}
      onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(query.trim().length>=2) void search();}}}
      onChange={e=>{setQuery(e.target.value);setOptions([]);setMatch(undefined);setNotice('');}}/></label>
    <button type="button" className="secondary" disabled={loading || query.trim().length<2} onClick={search}>{loading?'Searching…':'Search Open Library'}</button>
    {notice && <p role="status">{notice}</p>}
    {options.map(item=><button type="button" className="edition-option" key={item.openLibrary.edition}
      aria-pressed={item===match} onClick={e=>compare(e.currentTarget.form!,item)}>
      <strong>{item.title}</strong> {item.authors.join(', ')} · {item.openLibrary.edition}
    </button>)}
    {match && <div className="restore-review" key={match.openLibrary.edition}>
      <h4>Compare editions</h4>
      <p>Your entry · {original || 'No details yet'}</p>
      <p>Open Library · {[match.title,...match.authors,match.publisher,match.isbn || 'No ISBN'].filter(Boolean).join(' · ')}</p>
      <a className="source-link" href={'https://openlibrary.org/books/'+match.openLibrary.edition} target="_blank" rel="noreferrer">Check edition {match.openLibrary.edition}</a>
      <p className="muted">Linking fills blank fields only. Choose the format you own.</p>
      <button type="button" className="secondary" onClick={e=>{
        const form=e.currentTarget.form!;
        for(const [name,value] of Object.entries({title:match.title,authors:match.authors.join('\n'),isbn:match.isbn,publisher:match.publisher})) {
          const input=form.elements.namedItem(name) as HTMLInputElement;
          if(value && !input.value.trim()) input.value=value;
        }
        setNotice('Edition selected. Save the form to keep the link.');
        setOptions([]); setMatch(undefined);
        setLinked(match.openLibrary);
      }}>Confirm edition link</button>
    </div>}
    {linked && <><input type="hidden" name="olWork" value={linked.work}/><input type="hidden" name="olEdition" value={linked.edition}/>
      <button className="text-button" type="button" onClick={()=>{setLinked(undefined);setNotice('');}}>Cancel link to {linked.edition}</button></>}
  </details>;
}

export function ReadingEditor({work,reading,save,busy}: EditorProps & {work:Work;reading?:Reading}) {
  const {unit,total}=measure(work);
  const [value,setValue]=useState(String(reading?.position?.value ?? ''));
  const [quotes,setQuotes]=useState(reading?.quotes ?? []);
  const [error,setError]=useState('');
  const label = unit==='pages'?'Current page':unit==='seconds'?'Elapsed seconds':'Percent read';
  const position=value==='' ? null : {value:Number(value),unit};
  const update=(index:number,patch:Partial<Reading['quotes'][number]>) =>
    setQuotes(quotes.map((q,i)=>i===index ? {...q,...patch}:q));
  return <form className="reading-panel" onSubmit={async e=>{
    e.preventDefault();
    const next={position,quotes};
    if (!validReading(work,next)) return setError('Check the position against the length of this edition.');
    if (quotes.some(q=>!q.text.trim())) return setError('Enter a quote or remove its empty field.');
    setError('');
    await save({op:'reading',workId:work.id,reading:next},'Private reading details saved.');
  }}>
    <h3>Reading progress</h3>
    <p className="muted">Only you can see your position and quotes. Saving here leaves your status and diary unchanged.</p>
    <div className="reading-position">
      <label className="form-field">{label}<input type="number" min={0} step={unit==='percent'?0.1:1} max={total ?? 100000000}
        placeholder="Not started" value={value} onChange={e=>setValue(e.target.value)}/></label>
      <div><span>{position && positionText(work,{position,quotes})}</span>
        {total && <progress aria-label="Reading progress" max={total} value={position?.value ?? 0}/>}</div>
    </div>
    {quotes.map((quote,i)=><fieldset className="book-quote" key={i}>
      <legend>Private quote {i+1}</legend>
      <label className="form-field">Quote<textarea required maxLength={2000} value={quote.text} onChange={e=>update(i,{text:e.target.value})}/></label>
      <label className="form-field">Page or time (optional)<input maxLength={100} value={quote.reference} onChange={e=>update(i,{reference:e.target.value})}/></label>
      <button className="text-button" type="button" onClick={()=>setQuotes(quotes.filter((_,j)=>i!==j))}>Remove quote</button>
    </fieldset>)}
    {error && <p role="alert">{error}</p>}
    <div className="editor-actions">
      <button type="button" className="secondary" disabled={quotes.length>=100} onClick={()=>setQuotes([...quotes,{text:'',reference:''}])}>Add quote</button>
      <button type="submit" className="primary" disabled={busy}>Save reading details</button>
    </div>
  </form>;
}

export function ReadingGoal({state,save,busy,edit=false}:EditorProps & {state:LibraryState;edit?:boolean}) {
  const goal=state.preferences?.readingGoal;
  const [year,setYear]=useState(String(goal?.year ?? new Date().getFullYear()));
  const [target,setTarget]=useState(String(goal?.target ?? ''));
  const {reads,editions}=readingStats(state,Number(year));
  if(!edit && !goal) return null;
  return <section id={edit?'reading':undefined} className={edit?'settings-section':'reading-goal'} aria-label="Reading goal">
    <h3>{edit?'Private reading goal':year+' reading goal'}</h3>
    <p>{reads}{target && ' of '+target} {reads===1&&!target?'read':'reads'} · {editions} distinct {editions===1?'edition':'editions'}</p>
    {Number(target)>0 && <progress aria-label="Completed reads" value={reads} max={Number(target)} />}
    {edit && <form onSubmit={async e=>{
      e.preventDefault();
      await save({op:'reading-goal',goal:{year:Number(year),target:Number(target)}},'Reading goal saved privately.');
    }}>
      <p className="muted">Dated reads and rereads count toward your goal. Changing a book’s status alone doesn’t count.</p>
      <div className="tracking-fields">
        <label className="form-field">Reading year<input required type="number" min={1800} max={2200} value={year} onChange={e=>setYear(e.target.value)}/></label>
        <label className="form-field">Target reads<input required type="number" min={1} max={10000} value={target} onChange={e=>setTarget(e.target.value)}/></label>
      </div>
      <div className="editor-actions"><button className="primary" disabled={busy}>Save reading goal</button>
        {goal && <button type="button" className="secondary" disabled={busy} onClick={()=>save({op:'reading-goal',goal:null},'Reading goal disabled.')}>Disable goal</button>}
      </div>
    </form>}
  </section>;
}
