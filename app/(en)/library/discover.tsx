import {useMemo,useState} from 'react';
import type {LibraryState,Work} from '../../../lib/library/model';
import {modes,recommend} from '../../../lib/library/recommend';
import {Cover} from './cover';

export function Discover({state,categories,open}:{state:LibraryState;categories:Work['type'][];open:(w:Work)=>void}){
  const [mode,set]=useState<string>(modes[0]),[time,limit]=useState(0),[tag,query]=useState('');
  const [skips,skip]=useState<string[]>([]);
  const [now]=useState(()=>Date.now());
  const [expanded,expand]=useState(false);
  const choices=useMemo(()=>expanded?recommend(state,categories,mode,time,tag,now):[],[state,categories,mode,time,tag,now,expanded]);
  const picks=choices.filter(p=>!skips.includes(p.work.id)).slice(0,3);
  return <details className="utility" onToggle={e=>expand(e.currentTarget.open)}><summary>Match my mood and time</summary>
    <div className="tracking-fields">
      <label className="form-field">In the mood for<select value={mode} onChange={e=>set(e.target.value)}>{modes.map(m=><option key={m}>{m}</option>)}</select></label>
      <label className="form-field">Time available<select value={time} onChange={e=>limit(Number(e.target.value))}><option value={0}>Any length</option>{[15,30,60,90,120,180].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label>
    </div>
    <label className="form-field">Genre or personal tag<input type="search" value={tag} maxLength={48} onChange={e=>query(e.target.value)}/></label>
    {!!time && <p className="muted">Only titles with a time estimate in Private details qualify.</p>}
    {!picks.length && <p role="status">No matching titles. Try another mood or clear the time limit.</p>}
    {picks.map(({work,reasons})=><div className="recommendation" key={work.id}>
      <Cover work={work}/><div><button className="text-button" onClick={()=>open(work)}>{work.title}</button>
      <p className="muted">{reasons.join(' · ')}</p></div>
      <button className="text-button" onClick={()=>skip([...skips,work.id])}>Skip</button></div>)}
    {!!skips.length&&<button className="secondary" onClick={()=>skip([])}>Reset skipped titles</button>}
  </details>;
}
