import {useEffect,useMemo,useRef,useState,type ComponentProps} from 'react';
import {type LibraryState,type Work,typeNames} from '../../../lib/library/model';
import {titleSearch,searchKey} from '../../../lib/library/text';
import {Cover} from './cover';
import {Icon,Modal} from './controls';

// A scroll or a cancelled gesture must never open a menu or navigate.
export function TitleButton({actions,...props}:ComponentProps<'button'>&{actions?:()=>void}){
  const timer=useRef<number|undefined>(undefined);
  const origin=useRef({x:0,y:0});
  const held=useRef(false);
  const cancel=()=>{window.clearTimeout(timer.current);timer.current=undefined;};
  useEffect(()=>cancel,[]);
  return <button {...props} onPointerDown={e=>{
    cancel();held.current=false;
    if(!actions||!e.isPrimary||e.button!==0||e.pointerType==='mouse')return;
    origin.current={x:e.clientX,y:e.clientY};
    const button=e.currentTarget;
    timer.current=window.setTimeout(()=>{
      held.current=true;button.focus({preventScroll:true});actions();
    },520);
  }} onPointerMove={e=>{
    if(Math.hypot(e.clientX-origin.current.x,e.clientY-origin.current.y)>10)cancel();
  }} onPointerLeave={cancel} onPointerCancel={cancel} onPointerUp={cancel}
    onContextMenu={e=>{
      if(!actions)return;
      e.preventDefault();cancel();
      if(!held.current){e.currentTarget.focus({preventScroll:true});actions();}
    }}
    onClick={e=>{
      if(held.current&&e.detail){held.current=false;e.preventDefault();return;}
      props.onClick?.(e);
    }}/>;
}

export type HistoryItems={terms:string[];ids:string[]};
export function FindTitle({state,open,close,history,remember}:{history?:HistoryItems;remember?:(value:HistoryItems)=>void;state:LibraryState;open:(w:Work)=>void;close:()=>void}){
  const [query,setQuery]=useState('');
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>input.current?.focus());
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const search=useMemo(()=>{
    const visible=new Set([...state.records.filter(r=>!r.deletedAt).map(r=>r.workId),
      ...state.events.filter(e=>!e.deletedAt).map(e=>e.workId),
      ...state.lists.filter(l=>!l.deletedAt).flatMap(l=>l.workIds)]);
    return titleSearch(state.works.filter(w=>visible.has(w.id)));
  },[state]);
  const term=searchKey(query);
  function choose(w:Work){
    if(term&&history)remember?.({...history,terms:[query.trim(),...history.terms.filter(t=>searchKey(t)!==term)].slice(0,5)});
    open(w);
  }
  const recent=history?.ids.map(id=>search('').find(w=>w.id===id)).filter((w):w is Work=>!!w)??[];
  const results=useMemo(()=>search(query),[search,query]);
  const [limit,setLimit]=useState(20);
  return <Modal title="Search library" close={close}>
    <div className="find-title">
      <input ref={input} type="search" aria-label="Search all categories" maxLength={150} value={query}
        placeholder="Title, author or artist" onChange={e=>{setQuery(e.target.value);setLimit(20);}}
        onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&results.length&&term){e.preventDefault();choose(results[0]);}}}/>
      {!term&&history&&(!!history.terms.length||!!recent.length)&&<div className="find-history">
        <div><strong>Recent in this tab</strong><button className="text-button" onClick={()=>remember?.({ids:[],terms:[]})}>Clear history</button></div>
        {!!history.terms.length&&<div>{history.terms.map(t=><button key={t} className="chip" onClick={()=>{setQuery(t);input.current?.focus();}}>{t}</button>)}</div>}
        <div>{recent.map(w=><button key={w.id} aria-label={'Reopen '+w.title} onClick={()=>choose(w)}><Cover work={w}/></button>)}</div>
      </div>}
      <p className="muted" role="status">{results.length?`${results.length} ${results.length===1?'title':'titles'} across visible categories`:'No matches. Try another title, author or artist.'}</p>
      {results.slice(0,limit).map(w=><button key={w.id} className="find-result" onClick={()=>choose(w)}>
        <Cover work={w}/><span><strong dir="auto">{w.title}</strong>
        <small>{[typeNames[w.type],w.year,w.book?.authors.join(', ')||w.music?.credits.join(', ')].filter(Boolean).join(' · ')}</small></span>
        <Icon name="arrow"/></button>)}
      {limit<results.length&&<button className="secondary" onClick={()=>setLimit(limit+20)}>Show more</button>}
    </div>
  </Modal>;
}
