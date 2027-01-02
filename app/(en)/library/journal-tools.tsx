import {useState,useSyncExternalStore} from 'react';
import type {DiaryEvent} from '../../../lib/library/model';
const listen=(cb:()=>void)=>{
  window.addEventListener('storage',cb);
  window.addEventListener('taste-display',cb);
  return ()=>{window.removeEventListener('storage',cb);window.removeEventListener('taste-display',cb);};
};
export function useChoice(key:string,options:string[]){
  const value=useSyncExternalStore(listen,()=>{
    try {const raw=localStorage.getItem('taste.'+key);if(raw && options.includes(raw))return raw;} catch {}
    return options[0];
  },()=>options[0]);
  return [value,(next:string)=>{
    try {localStorage.setItem('taste.'+key,next);window.dispatchEvent(new Event('taste-display'));}
    catch {window.alert('Allow browser storage to remember this preference.');}
  }] as const;
}
export function DisplayPrefs(){
  const [landing,setLanding]=useChoice('landing',['overview','diary','collection','lists']);
  const [scores,setScores]=useChoice('scores',['show','hide']);
  return <details className="utility"><summary>Display on this device</summary>
    <label className="form-field">Start page<select value={landing} onChange={e=>setLanding(e.target.value)}>
      {['overview','collection','diary','lists'].map(p=><option key={p} value={p}>{p[0].toUpperCase()+p.slice(1)}</option>)}
    </select></label>
    <label className="check-label"><input type="checkbox" checked={scores==='hide'} onChange={e=>setScores(e.target.checked?'hide':'show')}/>Hide ratings while browsing</label>
    <p className="muted">Scores remain editable. Visitor sharing stays unchanged.</p>
  </details>;
}
const monthNames=new Intl.DateTimeFormat('en',{month:'long',year:'numeric',timeZone:'UTC'});
export function periodName(period:string){
  return period.length===7?monthNames.format(new Date(period+'-01T00:00:00Z')):period;
}

export function Calendar({events,select,embedded=false}:{events:DiaryEvent[];select:(day:string)=>void;embedded?:boolean}){
  const counts=new Map<string,number>();
  for(const e of events) if(e.date&&!e.deletedAt)counts.set(e.date,(counts.get(e.date)??0)+1);
  const months=[...new Set([...counts.keys()].map(d=>d.slice(0,7)))].sort().reverse();
  const [choice,setChoice]=useState('');
  const month=months.includes(choice)?choice:months[0];
  if(!month)return null;
  const [year,m]=month.split('-').map(Number);
  const start=new Date(year,m-1,1).getDay();
  return <>
    <label className="form-field">Month<select value={month} onChange={e=>setChoice(e.target.value)}>
      {months.map(x=><option value={x} key={x}>{embedded?periodName(x):x}</option>)}
    </select></label>
    <div className="day-grid">{'SMTWTFS'.split('').map((d,i)=><span key={i}>{d}</span>)}
      {Array.from({length:new Date(year,m,0).getDate()},(_,i)=>{
        const day=month+'-'+String(i+1).padStart(2,'0'),n=counts.get(day);
        const description=(embedded?(i+1)+' '+periodName(month):day)+' · '+(n??0)+(n===1?' entry':' entries');
        return <button key={day} disabled={!n} style={{gridColumn:i?undefined:start+1}} onClick={()=>select(day)}
          aria-label={description} title={description}>{i+1}{n&&<small>{embedded?null:n}</small>}</button>;
      })}
    </div>
  </>;
}
