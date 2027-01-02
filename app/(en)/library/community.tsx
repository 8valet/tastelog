import {useState} from 'react';

// No library props, persistence or transport. Unmounting clears the entire simulation.
export function Community(){
  const [enabled,set]=useState(false);
  return <details className="utility" onToggle={e=>{if(!e.currentTarget.open)set(false);}}>
    <summary>Community lab · off by default</summary>
    <p className="muted">Fictional profiles only. Nothing is sent or stored. Close this panel to clear all activity.</p>
    {!enabled?<button className="secondary" onClick={()=>set(true)}>Try community preview</button>:<Sandbox reset={()=>set(false)}/>}
  </details>;
}
const people=[
  {name:'Nia',taste:'Slow cinema · 2 shared genres',item:'Ferry at first light',date:'2026-03-15',review:'The last crossing was a dream.'},
  {name:'Sam',taste:'Short stories · 1 shared genre',item:'Letters from the coast',date:'2026-03-13',review:'The postcards form a map.'},
];
function Sandbox({reset}:{reset:()=>void}){
  const [following,follow]=useState<string[]>([]);
  const [blocked,block]=useState<string[]>([]);
  const [liked,like]=useState<string[]>([]);
  const [drafts,edit]=useState<Record<string,string>>({});
  const [list,add]=useState<string[]>([]);
  const [reports,report]=useState<string[]>([]);
  const toggle=(arr:string[],key:string)=>arr.includes(key)?arr.filter(k=>k!==key):[...arr,key];
  return <section className="report">
    <h3>People to discover</h3>
    {people.map(p=><div key={p.name} className="connection-row"><strong>{p.name}</strong>
      {!blocked.includes(p.name)&&<><span>{p.taste}</span>
        <button className="secondary" aria-pressed={following.includes(p.name)} onClick={()=>follow(toggle(following,p.name))}>Follow {p.name}</button></>}
      <button className="text-button" onClick={()=>{
        block(toggle(blocked,p.name));
        follow(following.filter(n=>n!==p.name));like(liked.filter(n=>n!==p.name));
        edit({...drafts,[p.name]:''});add(list.filter(n=>n!==p.item));
      }}>{blocked.includes(p.name)?'Unblock':'Block'} {p.name}</button>
    </div>)}
    <h4>Following · latest first</h4>
    {!following.length&&<p>Follow a sample profile to preview activity.</p>}
    {people.filter(p=>following.includes(p.name)&&!blocked.includes(p.name)).map(p=>
      <article key={p.name}><p>{p.date} · {p.name} reviewed</p><h4>{p.item}</h4>
        <details><summary>Spoiler review</summary><p>{p.review}</p></details>
        <div className="editor-actions">
          <button className="secondary" aria-pressed={liked.includes(p.name)} onClick={()=>like(toggle(liked,p.name))}>Like review</button>
          <button className="secondary" aria-pressed={list.includes(p.item)} onClick={()=>add(toggle(list,p.item))}>Suggest for group list</button>
          <button className="text-button" disabled={reports.includes(p.name)} onClick={()=>report([...reports,p.name])}>{reports.includes(p.name)?'Flagged locally':'Simulate report'}</button>
        </div>
        <label className="form-field">Recommendation draft for {p.name}<input maxLength={180} value={drafts[p.name]??''} onChange={e=>edit({...drafts,[p.name]:e.target.value})}/></label>
      </article>)}
    {!!list.length&&<p>Group list preview · {list.join(' / ')}</p>}
    <button className="secondary" onClick={reset}>Reset and exit preview</button>
  </section>;
}
