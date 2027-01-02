import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {listeningFileLimit,previewListeningFile,type ListeningPreview,type WindowDays} from '../../../lib/library/listener';
import type {LibraryState,Work} from '../../../lib/library/model';

type Actions={state:LibraryState;pick:(work:Work)=>void;openTitle:(work:Work)=>void};
type Track=ListeningPreview['topSongs'][number];

function trackKey(title:string,artist:string){
  return JSON.stringify([title,artist].map(v=>v.trim().normalize('NFC').toLowerCase()));
}

function trackDraft(song:Track):Work{
  return {
    id:'manual:report:'+crypto.randomUUID(),type:'music',title:song.title,
    music:{kind:'track',credits:[song.artist],...(song.album && {release:song.album})},
    year:null,poster:'',genres:[],episodes:null,seasons:null,summary:'',
    provider:'manual',providerId:'',sourceUrl:''
  };
}

function Report({report,state,pick,openTitle}:Actions & {report:ListeningPreview}){
  const matches=useMemo(()=>{
    const saved=new Set(state.records.filter(r=>!r.deletedAt).map(r=>r.workId));
    const index=new Map<string,Work[]>();
    for(const work of state.works){
      if(!saved.has(work.id) || work.music?.kind!=='track')continue;
      for(const key of new Set(work.music.credits.map(artist=>trackKey(work.title,artist)))){
        const list=index.get(key)??[];
        list.push(work);index.set(key,list);
      }
    }
    return index;
  },[state.works,state.records]);
  const peak=Math.max(1,...report.perDay.map(d=>d.hours));
  return <section className="report">
    <p role="status">{report.perDay[0].day} – {report.through} · {report.timeZone} · {report.days} of {report.range} days covered</p>
    <h3>{report.plays} {report.plays===1?'play':'plays'} · {report.hours} {report.hours===1?'hour':'hours'}</h3>
    <div aria-hidden="true" className="listening-bars" style={{gap:report.days>30?0:3}}>
      {report.perDay.map(d=><span key={d.day} title={d.day+' · '+d.hours+' h'} style={{height:100*d.hours/peak+'%'}}/>)}
    </div>
    <details><summary>Daily breakdown</summary>{report.perDay.map(d=><p key={d.day}>{d.day} · {d.hours} h</p>)}</details>
    {!!report.topArtists.length && <h4>Top artists</h4>}
    {report.topArtists.map(a=><p key={a.name}>{a.name} · {a.plays} plays</p>)}
    {!!report.topSongs.length && <><h4>On repeat</h4>
      <p>Review a track to save its details privately. Play counts stay out of your diary.</p></>}
    {report.topSongs.map((song,i)=>{
      const options=matches.get(trackKey(song.title,song.artist));
      return <div className="connection-row" key={i}>
        <p>{song.title} · {song.artist}{song.album && ' · '+song.album}<br/>{song.plays} plays</p>
        {options ? options.map((w,j)=><button key={w.id} className="secondary" type="button"
          onClick={()=>openTitle(w)}>View saved track{options.length>1 && ' '+(j+1)}{w.music?.release && ' · '+w.music.release}</button>) :
          <button type="button" className="secondary" aria-label={'Review track '+song.title} onClick={()=>pick(trackDraft(song))}>Review track</button>}
      </div>;
    })}
  </section>;
}

export function LocalListening({disconnect,...actions}:Actions & {disconnect:()=>void}){
  const [instance,setInstance]=useState(''),[user,setUser]=useState('');
  const [range,setRange]=useState<WindowDays>(7);
  const [report,show]=useState<ListeningPreview>();
  const [message,notice]=useState('');
  const pending=useRef(0);
  const cancel=useCallback(()=>{pending.current++;},[]);
  const reset=useCallback(()=>{
    cancel();
    show(undefined);notice('');
  },[cancel]);
  const clear=useCallback(()=>{
    reset();setInstance('');setUser('');setRange(7);
  },[reset]);
  useEffect(()=>{
    window.addEventListener('pagehide',clear);
    return ()=>{window.removeEventListener('pagehide',clear);cancel();};
  },[cancel,clear]);
  async function read(file?:File){
    reset();
    if(!file)return;
    if(file.size>listeningFileLimit)return notice('Choose a report up to 256 KiB.');
    const request=pending.current;
    try{
      const text=await file.text();
      if(pending.current===request)show(previewListeningFile(text,{user:user.trim(),instance:instance.trim(),range}));
    }catch{
      if(pending.current===request)notice('Check the listener, instance, period and report format. Household reports are unsupported.');
    }
  }
  return <details className="utility listening-review" onToggle={e=>{if(!e.currentTarget.open)clear();}}>
    <summary>Octo · private report</summary>
    <p>Choose a TasteLog summary for one listener. Reports stay in this tab and clear when you close the panel. Use aliases only. Never enter a password or token.</p>
    <p><a className="source-link" href="/library/octo-example.json" download>Download example JSON</a> · studio / river · 7 days</p>
    <div className="tracking-fields">
      <label className="form-field">Instance alias<input value={instance} autoComplete="off" maxLength={64}
        onChange={e=>{reset();setInstance(e.target.value);}}/></label>
      <label className="form-field">Listener alias<input value={user} autoComplete="off" maxLength={64}
        onChange={e=>{reset();setUser(e.target.value);}}/></label>
      <label className="form-field">Report period<select value={range} onChange={e=>{reset();setRange(Number(e.target.value) as WindowDays);}}>
        {[7,30,90,365].map(n=><option key={n} value={n}>{n} days</option>)}</select></label>
    </div>
    <label className="form-field">Octo summary JSON · up to 256 KiB<input type="file" accept=".json,application/json"
      disabled={!instance.trim()||!user.trim()} onChange={e=>{void read(e.target.files?.[0]);e.target.value='';}}/></label>
    {message && <p role="alert">{message}</p>}
    {report && <Report report={report} {...actions}/>}
    <button type="button" className="text-button" onClick={clear}>Clear report</button>
    <button type="button" className="text-button" onClick={()=>{clear();disconnect();}}>Turn off local reports</button>
  </details>;
}
