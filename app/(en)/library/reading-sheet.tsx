import { useState } from 'react';
import type { Command, LibraryRecord, Work } from '../../../lib/library/model';
import { measure, positionText } from '../../../lib/library/books';
import { Cover } from './cover';
import { Icon, Modal, RatingInput } from './controls';

export function ReadingSheet({work,record,close,save,busy,error,log}:{
  work:Work; record:LibraryRecord; close:()=>void; busy:boolean; error:string;
  log?:()=>void;
  save:(command:Command)=>Promise<boolean>;
}) {
  const {unit,total}=measure(work);
  const maximum=total??100000000;
  const increment=unit==='seconds'?60:1;
  const [value,setValue]=useState(String(record.reading?.position?.value??0));
  const [rating,rate]=useState(record.rating?.toString()??'');
  const [note,annotate]=useState('');
  const current=Number(value);
  const edited=note!=='' || value!==String(record.reading?.position?.value??0) || rating!==(record.rating?.toString()??'');
  const label=unit==='pages'?'Current page':unit==='seconds'?'Elapsed seconds':'Percent read';
  const change=(by:number)=>setValue(String(Math.min(maximum,Math.max(0,Math.round((current+by*increment)*10)/10))));
  return <Modal title="Reading progress" close={close}>
    <form className="reading-sheet" onSubmit={async e=>{
      e.preventDefault();
      const nextRating=rating?Number(rating):null;
      const ok=await save({op:'reading-progress',workId:work.id,position:{unit,value:current},
        ...(note.trim() && {note:note.trim()}),
        ...(record.visibility==='private' && nextRating!==record.rating && {rating:nextRating})});
      if (ok) close();
    }}>
      <div className="reading-book">
        <Cover work={work} eager/>
        <div><strong dir="auto">{work.title}</strong>
          <p dir="auto">{[work.format,work.year].filter(Boolean).join(' · ')}</p>
          <p>{positionText(work,record.reading) || work.book?.authors.join(', ')}</p>
        </div>
      </div>
      <div className="reading-steps">
        <label htmlFor="phone-position">{label}</label>
        <button type="button" aria-label="Decrease position" disabled={current<=0} onClick={()=>change(-1)}>−</button>
        <input id="phone-position" type="number" inputMode={unit==='percent'?'decimal':'numeric'} required min={0}
          max={maximum} step={unit==='percent'?'any':1} value={value} onChange={e=>setValue(e.target.value)}/>
        <button type="button" aria-label="Increase position" disabled={current>=maximum} onClick={()=>change(1)}><Icon name="plus"/></button>
      </div>
      {record.visibility==='private' && <RatingInput label="Your rating" value={rating} onChange={rate}/>}
      <textarea aria-label="Add a private note" rows={2} maxLength={2000} value={note} onChange={e=>annotate(e.target.value)} placeholder="Add a private note"/>
      {error && <p role="alert" className="error-message">{error}</p>}
      <button className="primary" type="submit" disabled={busy}><Icon name="check"/>{busy?'Saving…':'Save progress'}</button>
      <p className="muted">Private update · Keeps your status and diary unchanged.</p>
      {log && <button className="text-button log-reading" type="button" disabled={busy||edited} onClick={log}>Log a read</button>}
    </form>
  </Modal>;
}
