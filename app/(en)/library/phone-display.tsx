import {useMemo, useState, useSyncExternalStore} from 'react';
import type {LibraryState} from '../../../lib/library/model';
import {Cover} from './cover';

const key='tastelog.phone.display';
const options=['mono','icons','large'] as const;
type Option=typeof options[number];

function subscribe(change:()=>void) {
  const storage=(e:StorageEvent)=>{if(e.key===key || e.key===null)change();};
  window.addEventListener('storage',storage);
  window.addEventListener(key,change);
  return ()=>{window.removeEventListener('storage',storage);window.removeEventListener(key,change);};
}
function read() {
  try{return localStorage.getItem(key)??'';}catch{return '';}
}

export function usePhoneDisplay(){
  const stored=useSyncExternalStore(subscribe,read,()=>'');
  const [temporary,setTemporary]=useState<string>();
  const saved=(temporary??stored).split(' ');
  const flags=options.filter(name=>saved.includes(name));
  function write(next:Option[]){
    const value=next.join(' ');
    try{
      if(value)localStorage.setItem(key,value);
      else localStorage.removeItem(key);
      setTemporary(undefined);
      window.dispatchEvent(new Event(key));
    }catch{setTemporary(value);}
  }
  return {
    flags, limited:temporary!==undefined,
    toggle:(name:Option)=>write(flags.includes(name)?flags.filter(f=>f!==name):[...flags,name]),
    reset:()=>write([]),
  };
}

export function PhoneDisplay({display,state}:{display:ReturnType<typeof usePhoneDisplay>;state:LibraryState}){
  const preview=useMemo(()=>{
    const saved=new Set(state.records.filter(r=>!r.deletedAt).map(r=>r.workId));
    const defining=state.preferences?.defining??[];
    const works=state.works.filter(w=>saved.has(w.id) && (!state.preferences || state.preferences.visibleTypes.includes(w.type)));
    const favorites=defining.flatMap(id=>works.find(w=>w.id===id)??[]);
    return [...favorites,...works.filter(w=>!defining.includes(w.id)).slice(0,5-favorites.length)];
  },[state]);
  const labels={mono:'Black-and-white covers', icons:'Tab labels', large:'Large library covers'};
  return <section className="phone-appearance" aria-label="Phone display">
    <div className="display-sample">
      <div><h3>Phone display</h3><p className="muted">Only on this device</p></div>
      <span aria-hidden="true">{preview.map(w=><Cover key={w.id} work={w}/>)}</span>
    </div>
    {options.map(name=><button role="switch" type="button" key={name} onClick={()=>display.toggle(name)}
      aria-checked={name==='icons'?!display.flags.includes(name):display.flags.includes(name)}>
      {labels[name]}<span aria-hidden="true"/>
    </button>)}
    {display.limited && <p className="muted" role="status">Storage is unavailable. Changes last until you reload.</p>}
    <button className="text-button" type="button" disabled={!display.flags.length} onClick={display.reset}>Reset phone display</button>
  </section>;
}
