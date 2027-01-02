import {useState} from 'react';
import {Timeline} from './daily';
import {RegionalCalendar} from './regional-calendar';
import type {Actions} from './identity';
import {FieldSelect} from './controls';
import {typeNames,type Work} from '../../../lib/library/model';
import {upcoming,reminder} from '../../../lib/library/calendar';
import {libraryInsights} from '../../../lib/library/insights';

type Category=Work['type']|'';
export function Insights({state,today,open,categories,busy,save}:Actions & {today:string;open:(w:Work)=>void;categories:readonly Work['type'][]}){
  const [category,filter]=useState<Category>('');
  const {days,minutes,creators,genres,frequent,oldest,mean,rated,total}=libraryInsights(state,today,category);
  const releases=upcoming(state,today,category);
  const active=days.filter(d=>d.count);
  const title=(w:Work)=><button className="text-button" onClick={()=>open(w)}>{w.title}</button>;
  const ranked=(heading:string,values:[string,number][])=>values.length>0&&<section><h3>{heading}</h3>
    {values.map(([v,n])=><p key={v}>{v} <span>{n}</span></p>)}</section>;
  return <section className="insights">
    <div className="view-title"><div><p className="folio-label">Private · visible categories</p><h2>My insights</h2></div>
      <FieldSelect label="Category" value={category} onChange={value=>filter(value as Category)}
        options={[['','All categories'],...categories.map((c):[string,string]=>[c,typeNames[c]])]}/></div>
    {!category&&<Timeline state={state} today={today}/>}
    <h3>{active.length} active days in the last 12 weeks</h3>
    <div className="day-map" aria-hidden="true">{days.map(({date,count})=><span key={date} title={date+' · '+count} data-level={Math.min(3,count)}/>)}</div>
    <p className="muted">{days[0].date} to {today} · Brighter days have more diary entries.</p>
    {active.length>0&&<details className="utility"><summary>Entries by day</summary>{active.toReversed().map(d=><p key={d.date}>{d.date} · {d.count}</p>)}</details>}
    <details className="utility" open={releases.length>0}><summary>Upcoming releases · {releases.length}</summary>
      <p className="muted">Set a private date in Quick edit. Import a downloaded calendar file to request a reminder a day before release. Your calendar may sync the title and date to other devices. Changes here won’t update the file.</p>
      <RegionalCalendar state={state} today={today} category={category} busy={busy} save={save}/>
      {releases.map(({work,date})=><div className="detail-actions" key={work.id}><time dateTime={date}>{date}</time>{title(work)}
        <button className="secondary" aria-label={'Download reminder for '+work.title} onClick={()=>{
          const data=reminder(work.title,date,crypto.randomUUID(),new Date());
          const link=document.createElement('a');
          const url=URL.createObjectURL(new Blob([data],{type:'text/calendar;charset=utf-8'}));
          link.href=url;link.download='release-'+date+'.ics';link.click();
          setTimeout(()=>URL.revokeObjectURL(url),30000);
        }}>Download reminder</button></div>)}
    </details>
    <div className="insight-list">
      <section><h3>All time</h3>
        <p>Diary entries <span>{total}</span></p><p>Logged minutes <span>{minutes}</span></p>
        <p>Rated titles <span>{rated}</span></p>{mean&&<p>Average rating <span>{mean} / 5</span></p>}
      </section>
      {ranked('Genres by title',genres)}
      {ranked('Authors and artists by title',creators)}
      {frequent.length>0&&<section><h3>Most logged</h3>{frequent.map(({work,count})=><p key={work.id}>{title(work)} <span>{count}</span></p>)}</section>}
      {oldest.length>0&&<section><h3>Waiting the longest</h3>{oldest.map(w=><p key={w.id}>{title(w)}</p>)}</section>}
    </div>
  </section>;
}
