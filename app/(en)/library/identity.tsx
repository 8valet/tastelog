import {useState} from 'react';
import {types,typeNames,type LibraryState,type Command,type LibraryList,type Work} from '../../../lib/library/model';
import {matchesTitle} from '../../../lib/library/text';
import {Cover} from './cover';

export type Actions={state:LibraryState;busy:boolean;save:(c:Command,message?:string)=>Promise<boolean>};
export function IdentityPanel({state,busy,save}:Actions){
  const prefs=state.preferences;
  const [picks,choose]=useState(prefs?.defining??[]);
  const [search,query]=useState('');
  const enabled=prefs?.visibleTypes??types;
  const records=new Map(state.records.filter(r=>!r.deletedAt).map(r=>[r.workId,r]));
  const names=new Map(state.works.map(w=>[w.id,w.title]));
  const approved=(prefs?.defining??[]).filter(id=>records.get(id)?.visibility==='public');
  const year=new Date().getFullYear();
  return <details className="utility"><summary>Defining favorites and personal goals</summary>
    <h4>Five that feel like you</h4><p className="muted">Pick in display order. This shelf stays private until you share a selection separately.</p>
    <form onSubmit={e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      const targets=types.flatMap(type=>{
        if(!enabled.includes(type))return prefs?.targets?.filter(t=>t.type===type)??[];
        const count=Number(data.get(type));
        return count?[{type,year,count}]:[];
      });
      void save({op:'identity',defining:picks,targets},'Private goals and favorites saved.');
    }}>
      {!!picks.length&&<div className="signature"><div className="signature-row">{picks.map((id,i)=>{
        const work=state.works.find(w=>w.id===id);
        return work&&<button key={id} type="button" aria-label={'Feature '+work.title+' first'} disabled={!i} onClick={()=>choose([id,...picks.filter(x=>x!==id)])}><Cover work={work}/></button>;
      })}</div><p className="muted">Choose a cover to move it to the front.</p></div>}
      {picks.map((id,i)=><div className="connection-row" key={id}>{i+1} · {names.get(id)}
        <button type="button" className="text-button" onClick={()=>choose(picks.filter(x=>x!==id))}>Remove {names.get(id)}</button></div>)}
      {picks.length<5 && <><label className="form-field">Find a defining favorite<input type="search" value={search} onChange={e=>query(e.target.value)}/></label>
        <div className="editor-actions">{state.works.filter(w=>enabled.includes(w.type)&&records.has(w.id)&&!picks.includes(w.id)&&matchesTitle(w,search)).slice(0,8).map(w=>
          <button key={w.id} type="button" className="secondary" onClick={()=>choose([...picks,w.id])}>+ {w.title}</button>)}</div></>}
      <h4>Private goals · {year}</h4>
      <p className="muted">Count dated diary entries, including repeat visits. An episode range counts as one entry. Clear a number to stop tracking it.</p>
      <div className="tracking-fields">{enabled.map(t=><label className="form-field" key={t}>{typeNames[t]} entries<input type="number" min="1" max="20000" name={t} defaultValue={prefs?.targets?.find(item=>item.type===t&&item.year===year)?.count}/></label>)}</div>
      <button className="primary" disabled={busy}>Save private choices</button>
    </form>
    {state.publishedProfile && <div className="editor-actions">
      {approved.length>0 && <><p>Public preview · {approved.map(id=>names.get(id)).join(' / ')}</p>
        <button className="secondary" disabled={busy} onClick={()=>save({op:'share-picks',defining:approved})}>Share these favorites</button></>}
      {!!state.publishedProfile.defining?.length && <button className="text-button" disabled={busy} onClick={()=>save({op:'share-picks',defining:[]})}>Unshare favorites</button>}
    </div>}
  </details>;
}

export function IdentityShelf({state,owner,open}:{state:LibraryState;owner:boolean;open:(w:Work)=>void}){
  const works=new Map(state.works.map(w=>[w.id,w]));
  const ids=((owner?state.preferences:state.publishedProfile)?.defining??[]).filter(id=>works.has(id));
  const year=new Date().getFullYear();
  const goals=owner?state.preferences?.targets?.filter(t=>t.year===year && state.preferences?.visibleTypes.includes(t.type)):[];
  if(!ids.length&&!goals?.length)return null;

  return <section className="signature">
    {!!ids.length && <><h2>{(owner?state.preferences?.draft??state.publishedProfile:state.publishedProfile)?.showcase||'Defining favorites'}</h2><div className="signature-row">{ids.map(id=>{
      const w=works.get(id);
      return w?<button key={id} aria-label={w.title} onClick={()=>open(w)}><Cover work={w} eager/><span className="shelf-name">{w.title}</span></button>:null;
    })}</div></>}
    {!!goals?.length && <details className="utility"><summary>My goals · {year}</summary>{goals.map(g=>{
      const count=state.events.filter(e=>!e.deletedAt&&e.date?.startsWith(year+'-')&&works.get(e.workId)?.type===g.type).length;
      return <p key={g.type}>{typeNames[g.type]} · {count} of {g.count} entries</p>;
    })}</details>}
  </section>;
}

export function ListNote({list,id}:{list?:LibraryList;id:string}){
  if(!list)return null;
  const caption=list.captions?.find(c=>c.workId===id);
  return (list.ranked||caption)?<p className="list-note">{list.ranked && '#'+(list.workIds.indexOf(id)+1)+' '}{caption?.text}</p>:null;
}
