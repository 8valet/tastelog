import {useState} from 'react';
import {ListenerSwitch} from './listening-panel';
import {harbor,harborDetail,harborWatchlist} from '../../../lib/library/connectors';
import {type MediaType,typeNames} from '../../../lib/library/media';
import type {Work} from '../../../lib/library/model';
import {useChoice} from './journal-tools';

// 'harbor' was the stored preference for the original Stremio protocol handler.
const apps={manual:'TasteLog only',community:'Harbor Community',stremio:'Stremio',web:'Stremio Web',harbor:'Legacy Stremio handler'};
type App=keyof typeof apps;
const handlers=Object.keys(apps) as App[];
function choices(){
  return handlers.map(key=><option value={key} key={key}>{apps[key]}</option>);
}
function useApp(type:MediaType){
  const [value,set]=useChoice('preferred.'+type,handlers);
  return [value as App,set] as const;
}

function AddonSetup(){
  const [message,report]=useState('');
  const [manifest,setManifest]=useState('');
  async function check(){
    const address=location.origin+'/stremio/manifest.json';
    try{
      const r=await fetch(address,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000)});
      if(!r.ok || (await r.json()).id!=='app.tastelog.quickadd')throw Error();
      setManifest(address);
    }catch{report('The add-on is unavailable at this address. Paste a title link into Add title instead.');}
  }
  async function copy(){
    try{await navigator.clipboard.writeText(manifest);report('Copied. Paste the link into your app’s add-on manager.');}
    catch{report('Select the link above and copy it manually.');}
  }
  return <details className="review-options" onToggle={e=>{
    if(e.currentTarget.open&&!manifest)void check();
  }}>
    <summary>Quick Add inside your app</summary>
    <p>Install once in Stremio or a compatible Harbor build. Choose TasteLog in a title’s sources to review it here. Nothing saves until you confirm.</p>
    <p className="muted">Your app can send this server the IDs of titles you browse and may sync the add-on address to your account. The add-on cannot read your library. Remove it in your app’s add-on manager.</p>
    {manifest && (manifest.startsWith('https:')?<div className="inline-actions">
      <a className="secondary" href={manifest.replace('https:', 'stremio:')}>Install in Stremio</a>
    </div>:<p className="muted">Local test address. For another device use your own HTTPS library.</p>)}
    <label className="form-field">Add-on link<input readOnly value={manifest} onFocus={e=>e.currentTarget.select()}/></label>
    <button type="button" className="secondary" disabled={!manifest} onClick={copy}>Copy add-on link</button>
    <p role="status">{message}</p>
  </details>;
}

export function Connections(){
  const [bridge,setBridge]=useChoice('harbor-bridge',['off','on']);
  const [grant,setGrant]=useChoice('launch',['off','on']);
  const [movie,setMovie]=useApp('movies'),[tv,setTv]=useApp('tv'),[anime,setAnime]=useApp('anime');
  const prefs=[movie,tv,anime], setters=[setMovie,setTv,setAnime];
  const selected=grant==='off'?'manual':prefs.every(v=>v===movie)?movie:'custom';
  function change(value:string,index?:number){
    const next=prefs.map((v,i)=>index===undefined||index===i?value:v);
    next.forEach((v,i)=>setters[i](v));
    setGrant(next.every(v=>v==='manual')?'off':'on');
    if(!next.includes('community')&&!next.includes('harbor'))setBridge('off');
  }
  return <details className="utility"><summary>Optional integrations</summary>
    <h4>Harbor &amp; Stremio</h4>
    <label className="form-field">Open movies, TV shows and anime in
      <select value={selected} onChange={e=>change(e.target.value)}>
        {selected==='custom'&&<option disabled value="custom">Different apps by category</option>}{choices()}
      </select>
    </label>
    <p className="muted">Applies on this device. Open a title to send its catalog ID. Use Stremio Web if you don’t have the app.</p>
    {grant==='on' && <details className="review-options">
      <summary>Choose by category</summary>
      {harbor.media.map((type,i)=><label key={type} className="form-field">{typeNames[type]} application
        <select value={prefs[i]} onChange={e=>change(e.target.value,i)}>{choices()}</select>
      </label>)}
    </details>}
    <p>To bring a title here, choose <strong>Add title</strong> and paste its detail link in the title field.</p>
    <AddonSetup/>
    {grant==='on' && (prefs.includes('community')||prefs.includes('harbor')) && <details className="review-options">
      <summary>Harbor watchlist</summary>
      <p>Standard Harbor users can open a title and add it there. Only enable direct requests if you installed the TasteLog companion patch.</p>
      <label className="check-label"><input type="checkbox" checked={bridge==='on'} onChange={e=>setBridge(e.target.checked?'on':'off')}/>Enable Harbor companion requests</label>
    </details>}
    <ListenerSwitch/>
  </details>;
}

export function HarborAction({work}:{work:Work}){
  const [app]=useApp(work.type);
  const [grant]=useChoice('launch',['off','on']);
  const [bridge]=useChoice('harbor-bridge',['off','on']);
  if(grant!=='on'||app==='manual'||!harbor.media.includes(work.type))return null;
  const scheme=app==='community'?'harbor':app==='harbor'?'legacy':app;
  const label=app==='community'?'Harbor':app==='harbor'?'Stremio handler':apps[app];
  const uri=harborDetail(work,scheme);
  const request=bridge==='on' && (app==='community'||app==='harbor') && harborWatchlist(work);
  const web=harborDetail(work,'web');
  return <div key={work.id} className="utility">
    {uri?<a className="secondary" href={uri} target={app==='web'?'_blank':undefined} rel="noreferrer">Open in {label}</a>:
      <p>Search for “{work.title}” in {label}. This entry has no compatible catalog link.</p>}
    {uri && app!=='web' && <details className="review-options">
      <summary>Didn’t open?</summary>
      <p>Search for “{work.title}” in {label}. Some catalog IDs need a matching add-on.</p>
      <a className="text-button" href={web} target="_blank" rel="noreferrer">Try Stremio Web</a>
    </details>}
    {uri && request && <details className="review-options">
      <summary>Review Harbor add</summary>
      <p>Send “{work.title}” ({decodeURIComponent(uri.split('/').pop()!)}) to Harbor’s watchlist?</p>
      <p className="muted">Confirm in Harbor and check the watchlist there before retrying. TasteLog receives no reply and records no progress.</p>
      <a className="secondary" href={request}>Continue to Harbor</a>
    </details>}
  </div>;
}
