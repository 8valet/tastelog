import { useRef, useState } from 'react';
import { historyFile, reviewListens, windowSchema, type HistoryFile, type ListenBatch } from '../../../lib/library/listening-import';
import { applyCommand, type LibraryState } from '../../../lib/library/model';
import { musicLabels } from '../../../lib/library/music';
import type { EditorProps } from './library-settings';

export function ListeningReview({state,busy,save,revision}:EditorProps & {state:LibraryState;revision:number}) {
  const input=useRef<HTMLInputElement>(null);
  const [file,setFile]=useState<HistoryFile>();
  const [from,setFrom]=useState(''), [to,setTo]=useState('');
  const [reviewing,setReviewing]=useState(false);
  const [error,setError]=useState('');
  function clear(){setReviewing(false);setError('');}
  async function read(selected?:File) {
    clear();setFile(undefined);
    if(!selected) return;
    try {
      if(selected.size>500000) throw new Error();
      const data=historyFile.parse(JSON.parse(await selected.text()));
      if(input.current?.files?.[0]!==selected) return;
      const dates=data.plays.map(p=>p.date).sort();
      setFrom(dates[0]);setTo(dates.at(-1)!);setFile(data);
    } catch {
      if(input.current?.files?.[0]===selected)
        setError('Choose a complete listening file with 1–200 valid plays, up to 500 KB.');
    }
  }
  function preview(){
    if(!file) return;
    clear();
    const range=windowSchema.safeParse({from,to});
    if(!range.success) return setError('Choose a valid window of up to 31 days.');
    setReviewing(true);
  }
  return <details className="review-options listening-review"><summary>Import listening history</summary>
    <p>Choose a TasteLog listening JSON file. Review happens locally. Only confirmed matches to saved albums or tracks are imported, up to 25 at a time.</p>
    <label className="form-field">Listening JSON<input ref={input} type="file" accept=".json,application/json" disabled={busy} onChange={e=>read(e.target.files?.[0])}/></label>
    {file && <>
      <div className="tracking-fields">
        <label className="form-field">First day<input type="date" value={from} onChange={e=>{clear();setFrom(e.target.value);}} /></label>
        <label className="form-field">Last day<input type="date" value={to} onChange={e=>{clear();setTo(e.target.value);}} /></label>
      </div>
      <button type="button" className="secondary" disabled={busy} onClick={preview}>Review listens</button>
    </>}
    {file && reviewing && <ListeningBatch key={revision} state={state} file={file} from={from} to={to} save={save} busy={busy} />}
    {file && <button type="button" className="text-button" disabled={busy} onClick={()=>{
      clear();setFile(undefined);if(input.current) input.current.value='';
    }}>Clear file</button>}
    {error && <p role="alert">{error}</p>}
  </details>;
}

// Each confirmed save changes the revision. Recheck the file against that
// snapshot and discard the old choices, IDs and consent before the next batch.
function ListeningBatch({state,file,from,to,busy,save}:EditorProps & {
  state:LibraryState;file:HistoryFile;from:string;to:string;
}) {
  const [preview]=useState(()=>{
    try {
      const review=reviewListens(state,file,{from,to});
      let remaining=25;
      const choices=review.rows.map(({options})=>{
        if(options.length!==1 || remaining===0) return '';
        remaining--;
        return options[0].id;
      });
      return {review,choices,ids:review.rows.map(()=>crypto.randomUUID())};
    } catch(e) { return {error:e instanceof Error ? e.message : 'Check the listening file.'}; }
  });
  const [choices,setChoices]=useState<string[]>(preview.choices ?? []);
  const [confirmed,setConfirmed]=useState(false);
  if(!preview.review) return <p role="alert">{preview.error}</p>;
  const {review,ids}=preview;
  const labels=musicLabels(state);
  const entries=review.rows.flatMap(({play},i)=>choices[i] ? [{play,workId:choices[i],eventId:ids[i]}] : []);
  const batch:ListenBatch={op:'import-listens',entries,window:{from,to},source:file.source};
  let blocked='';
  if(entries.length>25) blocked='Select at most 25 plays at a time.';
  else if(entries.length) {
    try { applyCommand(state,batch,'preview:'+ids[0]); }
    catch(e) { blocked=e instanceof Error ? e.message : 'Review the selected plays.'; }
  }
  return <>
      {review.rows.length>25 && <p>Up to 25 matches are selected. After saving, review the remaining plays from this file.</p>}
      <p role="status">{review.rows.filter(r=>r.options.length===1).length} new · {review.existing} existing · {review.skipped} skipped · {review.rows.filter(r=>r.options.length>1).length} needs review</p>
      <p className="muted">Repeated IDs count as existing. Removed, unmatched and out-of-range plays are skipped.</p>
      {review.rows.map(({play,options},i)=><label className="form-field" key={ids[i]}>
        {play.date} · {play.title} · {play.artist}
        <select value={choices[i]} disabled={busy} onChange={e=>{
          setChoices(choices.map((v,j)=>j===i?e.target.value:v));setConfirmed(false);
        }}><option value="">Skip for this batch</option>
          {options.map(w=><option key={w.id} value={w.id}>{[w.title,labels.describe(w),w.year,options.length>1?w.id:''].filter(Boolean).join(' · ')}</option>)}
        </select></label>)}
      {blocked && <p role="alert">{blocked}</p>}
      {!!entries.length && !blocked && <>
        <p>{entries.length} selected. Ratings, status and sharing stay unchanged.</p>
        <label className="check-label"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Confirm private import</label>
        <button className="primary" type="button" disabled={busy || !confirmed} onClick={async()=>{
          await save(batch,'Listening history imported privately.');
        }}>Import private listens</button>
      </>}
  </>;
}
