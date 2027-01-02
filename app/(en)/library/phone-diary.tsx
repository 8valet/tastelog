import {useId, useState, type ReactNode} from 'react';
import type {Work,DiaryEvent} from '../../../lib/library/model';
import {Cover} from './cover';
import {Icon,Stars} from './controls';
import {phoneActivity} from './phone-overview';

export function DiaryTools({phone, filters, calendar, memories, summary, reset}:{
  phone:boolean; filters:ReactNode; calendar:ReactNode; memories:ReactNode; summary:string; reset:ReactNode;
}){
  const [open,setOpen]=useState<string[]>([]);
  const selected=open.at(-1);
  const id=useId();
  // The same report and calendar stay mounted when a resize changes the controls.
  // Desktop disclosures are independent. The phone shows the last one opened.
  function panel(label:string,title:string,content:ReactNode){
    const expanded=open.includes(label);
    return <details className={phone?'diary-panel':'utility'} id={id+label}
      hidden={phone && selected!==label} open={expanded}>
      <summary hidden={phone} onClick={event=>{
        event.preventDefault();
        setOpen(expanded?open.filter(item=>item!==label):[...open,label]);
      }}>{title}</summary>
      {expanded && content}
    </details>;
  }
  return <>
    {phone && <div className="diary-tools">
      {['Search and filter',...(calendar?['Calendar']:[]),'Memories'].map(label=>
        <button key={label} type="button" aria-expanded={selected===label}
          aria-controls={label==='Search and filter'?id:id+label}
          onClick={()=>setOpen(label===selected?[]:[label])}>
          {label}
        </button>)}
    </div>}
    {phone && <div id={id} className="diary-panel" hidden={selected!=='Search and filter'}>{filters}</div>}
    {panel('Memories','Monthly and annual memories',memories)}
    {calendar && panel('Calendar','Calendar',calendar)}
    {phone && summary && <div className="diary-selection">
      <span role="status" dir="auto">{summary}</span>{reset}
    </div>}
  </>;
}

export function PhoneDiaryEntry({work,event,open,edit,again}:{
  work:Work;event:DiaryEvent;open:()=>void;edit:()=>void;again?:(()=>void);
}){
  return <article className="diary-entry phone-entry">
    <Cover work={work}/>
    <div>
      <button type="button" className="diary-title" dir="auto" onClick={open}>{work.title}</button>
      <small dir="auto">{phoneActivity(work,event)}</small>
      {event.rating!=null && <Stars rating={event.rating}/>}
      {event.review && (event.spoiler || event.review.length>200
        ? <details className="phone-review"><summary>{event.spoiler?'Spoiler review':'Read review'}</summary><p dir="auto">{event.review}</p></details>
        : <p dir="auto">{event.review}</p>)}
      {event.visibility==='public' && <small className="publication">Published</small>}
      <details className="entry-actions">
        <summary aria-label={'Options for '+work.title}><Icon name="more"/></summary>
        <div>
          <small>{event.visibility==='public'?'Published':'Private'}</small>
          <button type="button" className="text-button" onClick={edit}>Edit</button>
          {again && <button type="button" className="text-button" onClick={again}>Log again</button>}
        </div>
      </details>
    </div>
  </article>;
}
