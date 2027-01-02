import {useCallback,useEffect,useRef,useState} from 'react';
import type {LibraryState,Work} from '../../../lib/library/model';
import {LocalListening} from './local-listening';
import {demoListener,refreshListening,type WindowDays,type Snapshot} from '../../../lib/library/listener';
import {useChoice} from './journal-tools';

const modes=['off','demo','file'];
export function ListenerSwitch(){
  const [mode,set]=useChoice('listening',modes);
  return <><h4>Octo listening</h4>
    <p className="muted">Enable Music in your library to preview a single listener’s summary or try fictional tracks. This device remembers only the mode. There’s no live connection.</p>
    <label className="check-label"><input type="checkbox" checked={mode==='file'} onChange={e=>set(e.target.checked?'file':'off')}/>Preview local Octo reports</label>
    <label className="check-label"><input type="checkbox" checked={mode==='demo'} onChange={e=>set(e.target.checked?'demo':'off')}/>Enable sample listening reports</label>
    {mode!=='off' && <a className="source-link" href="/admin/library?view=collection&type=music&status=all">Open Music</a>}</>;
}
export function ListeningPanel({pick,state,openTitle}:{pick:(w:Work)=>void;state:LibraryState;openTitle:(w:Work)=>void}){
  const [mode,set]=useChoice('listening',modes);
  if(mode==='file')return <LocalListening state={state} pick={pick} openTitle={openTitle} disconnect={()=>set('off')}/>;
  return mode==='demo'?<Report pick={pick} disconnect={()=>set('off')}/>:null;
}
function Report({pick,disconnect}:{pick:(w:Work)=>void;disconnect:()=>void}){
  const [days,change]=useState<WindowDays>(7);
  const [report,show]=useState<Snapshot>();
  const [stamp,setStamp]=useState('');
  const [scheduled,schedule]=useState(false);
  const [failure,fail]=useState('');
  const [scenario,simulate]=useState('normal');
  const active=useRef<AbortController|null>(null);
  const refresh=useCallback(async (period:WindowDays)=>{
    active.current?.abort();
    const controller=new AbortController();
    active.current=controller;
    try{
      const next=await refreshListening('demo-listener',period,async (range,signal)=>{
        if(scenario==='limited'||scenario==='denied')throw Error('Simulated refusal');
        const sample=await demoListener(range,signal);
        return scenario==='switched'?{...sample as object,user:'another-listener'}:sample;
      },controller.signal);
      if(!controller.signal.aborted){show(next);setStamp(new Date().toLocaleTimeString());fail('');}
    }catch{if(!controller.signal.aborted){show(undefined);schedule(false);fail(scenario==='limited'?'Rate limited. Automatic refresh paused. Try again later.':'Unable to verify this listener. Reconnect and retry.');}}
  },[scenario]);
  useEffect(()=>{
    const timer=scheduled?window.setInterval(()=>void refresh(days),900000):undefined;
    return ()=>{window.clearInterval(timer);active.current?.abort();};
  },[scheduled,days,refresh]);
  const data=report?.rollup;
  return <details className="utility"><summary>Listening · private sample</summary>
    <p className="muted">Octo simulation · fictional tracks. Saving a sample opens Quick Add. No automatic diary entries.</p>
    <label className="form-field">Rolling period<select value={days} onChange={e=>{active.current?.abort();change(Number(e.target.value) as WindowDays);show(undefined);}}>{[7,30,90,365].map(n=><option key={n} value={n}>Last {n} days</option>)}</select></label>
    <label className="form-field">Simulated listener response<select value={scenario} onChange={e=>{
      active.current?.abort();schedule(false);show(undefined);fail('');simulate(e.target.value);
    }}><option value="normal">Verified sample</option><option value="limited">Rate limit</option><option value="denied">Access revoked</option><option value="switched">Changed listener</option></select></label>
    <button className="secondary" onClick={()=>refresh(days)}>Refresh report</button>
    <label className="check-label"><input type="checkbox" checked={scheduled} onChange={e=>schedule(e.target.checked)}/>Refresh every 15 minutes while on this page</label>
    {failure && <p role="alert">{failure}</p>}
    {report && data && <section className="report">
      <p>Last refreshed {stamp} · {report.timeZone} · {data.days} days covered {data.days<days && '· Incomplete period'}</p>
      <h3>{data.plays} plays · {data.hours} hours</h3>
      <div className="listening-bars">{data.perDay.map(d=><span key={d.day} title={d.day+' · '+d.hours+' h'} style={{height:100*d.hours/Math.max(1,...data.perDay.map(v=>v.hours))+'%'}} />)}</div>
      <details><summary>Daily breakdown</summary>{data.perDay.map(d=><p key={d.day}>{d.day} · {d.hours} h</p>)}</details>
      <h4>Top artists</h4>{data.topArtists.map(a=><p key={a.name}>{a.name} · {a.plays} plays</p>)}
      <h4>On repeat</h4>{data.topSongs.map(song=><div className="connection-row" key={song.songId}><p>{song.title} · {song.artist}<br/>{song.plays} plays</p>
        <button className="secondary" onClick={()=>pick({id:'manual:sample:'+song.songId,type:'music',title:song.title,music:{kind:'track',credits:[song.artist]},year:null,poster:'',genres:[],episodes:null,seasons:null,summary:'',provider:'manual',providerId:'',sourceUrl:''})}>Review track</button></div>)}
      <p>Album rankings, recent plays and all-time totals are unavailable.</p></section>}
    <button className="text-button" onClick={disconnect}>Disconnect and clear sample</button>
  </details>;
}
