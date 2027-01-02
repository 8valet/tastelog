/* eslint-disable @next/next/no-img-element */
import {useState} from 'react';
import type {LibraryState} from '../../../lib/library/model';
import type {Profile} from '../../../lib/library/preferences';
import {types,typeNames} from '../../../lib/library/media';
import {PictureInput} from './artwork';

export function Banner({profile}:{profile:Profile}){
  return profile.banner?<img className="profile-banner" src={profile.banner} alt="" style={{objectPosition:'50% '+(profile.focus??50)+'%'}}/>:null;
}

export function Highlights({profile,state}:{profile:Profile;state:LibraryState}){
  if(!profile.showStats&&!profile.showMilestones)return null;
  const ids=new Set(state.records.filter(r=>!r.deletedAt).map(r=>r.workId));
  const count=new Set(state.works.filter(w=>ids.has(w.id)).map(w=>w.type)).size;
  const entries=state.events.filter(e=>!e.deletedAt).length;
  const badges=[ids.size>=1&&'First shelf',ids.size>=50&&'50 titles',count>=4&&'Explorer',entries>=10&&'Diarist',entries>=100&&'100 logs'].filter(Boolean);
  return <div className="profile-highlights">
    {profile.showStats&&<span>{ids.size} titles · {count} categories · {entries} diary entries</span>}
    {profile.showMilestones&&badges.map(b=><small key={String(b)}>{b}</small>)}
  </div>;
}

// Build a local card from the fields shown in the editor. No collection data or private URLs.
async function renderCard(p:Profile){
  const canvas=document.createElement('canvas');
  canvas.width=1200;canvas.height=630;
  const g=canvas.getContext('2d')!;
  g.fillStyle='#101113';g.fillRect(0,0,1200,630);
  const load=async(src:string)=>{const image=new Image();image.src=src;await image.decode();return image;};
  if(p.banner){
    const bg=await load(p.banner);
    const h=bg.width*300/1200;
    g.drawImage(bg,0,(bg.height-h)*(p.focus??50)/100,bg.width,h,0,0,1200,300);
  }
  g.save();g.beginPath();g.arc(136,280,80,0,Math.PI*2);g.clip();
  g.fillStyle='#eee';g.fillRect(56,200,160,160);
  if(p.photo)g.drawImage(await load(p.photo),56,200,160,160);
  else {g.fillStyle='#111';g.font='bold 64px sans-serif';g.textAlign='center';g.fillText(Array.from(p.name.trim())[0]??'T',136,302);}
  g.restore();
  g.fillStyle='#fff';g.font='bold 58px sans-serif';g.fillText(p.name,60,444,1080);
  g.fillStyle='#d0d0d0';g.font='32px sans-serif';g.fillText(p.tagline??'',60,505,1080);
  g.font='bold 24px sans-serif';g.fillText('TasteLog',60,580);
  const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download='tastelog-profile.png';a.click();
}

export function ProfileExtras({profile,update,disabled,processing,problem,state}:{
  profile:Profile;update:(patch:Partial<Profile>)=>void;disabled:boolean;processing:(v:boolean)=>void;problem:(v:string)=>void;state:LibraryState;
}){
  const [error,setError]=useState(false);
  return <>
    <div className="editor-actions">
      <PictureInput label={profile.banner?'Replace banner':'Upload banner'} kind="wide" disabled={disabled}
        begin={()=>{processing(true);problem('');}} finish={data=>{
          processing(false);
          if(data)update({banner:data,focus:50});else problem('Choose a readable JPG, PNG or WebP up to 8 MB.');
        }}/>
      {profile.banner&&<button type="button" className="text-button" disabled={disabled} onClick={()=>update({banner:undefined,focus:undefined})}>Remove banner</button>}
    </div>
    {profile.banner&&<label className="form-field">Banner position<input type="range" min="0" max="100" value={profile.focus??50} onChange={e=>update({focus:e.target.valueAsNumber})}/></label>}
    <label className="form-field">Tagline<input maxLength={100} value={profile.tagline??''} placeholder="A line about your taste" onChange={e=>update({tagline:e.target.value})}/></label>
    <details className="utility"><summary>Showcase and shelf labels</summary>
      <p className="muted">These labels are included when you publish your profile. Your favorite titles are shared separately.</p>
      <label className="form-field">Showcase name<input maxLength={48} placeholder="Defining favorites" value={profile.showcase??''} onChange={e=>update({showcase:e.target.value})}/></label>
      {types.map(type=>{
        const shelf=profile.shelves?.[type]??{name:'',description:''};
        const change=(patch:Partial<typeof shelf>)=>update({shelves:{...profile.shelves,[type]:{...shelf,...patch}}});
        return <div className="shelf-fields" key={type}>
          <label className="form-field">{typeNames[type]} shelf<input placeholder={typeNames[type]} value={shelf.name} maxLength={48} onChange={e=>change({name:e.target.value})}/></label>
          <label className="form-field">{typeNames[type]} description<input value={shelf.description} maxLength={120} onChange={e=>change({description:e.target.value})}/></label>
        </div>;
      })}
    </details>
    <div className="profile-options">
      <label><input type="checkbox" checked={!!profile.showStats} onChange={e=>update({showStats:e.target.checked})}/> Library counts</label>
      <label><input type="checkbox" checked={!!profile.showMilestones} onChange={e=>update({showMilestones:e.target.checked})}/> Milestones</label>
    </div>
    <p className="muted">Visitors see counts and milestones based only on shared activity. This preview uses your own library.</p>
    <Highlights profile={profile} state={state}/>
    <details className="utility"><summary>Share a profile card</summary>
      <p className="muted">The PNG includes your draft name, tagline, banner and photo or initial. Downloading keeps your profile private.</p>
      <button className="secondary" disabled={disabled||!profile.name.trim()} onClick={()=>{setError(false);void renderCard(profile).catch(()=>setError(true));}}>Download profile card</button>
      {error&&<p role="alert">Could not create this picture. Try a different photo.</p>}
    </details>
  </>;
}
