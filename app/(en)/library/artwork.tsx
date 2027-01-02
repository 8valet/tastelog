/* eslint-disable @next/next/no-img-element */
import {useContext,useState} from 'react';
import type {Work} from '../../../lib/library/model';
import type {Artwork} from '../../../lib/library/preferences';
import {ArtworkContext,Cover,Landscape} from './cover';
import {profilePhoto} from './profile-photo';
import type {EditorProps} from './library-settings';

export function Backdrop({work}:{work:Work}){
  const src=useContext(ArtworkContext).get(work.id)?.backdrop;
  return <div className="spotlight-art" aria-hidden="true">
    {src?<img className="wide-art" alt="" src={src}/>:<Cover key={work.id} work={work} eager/>}
  </div>;
}

export function PictureInput({label,kind,disabled,begin,finish}:{label:string;kind:'wide'|'cover'|'square';disabled:boolean;begin:()=>void;finish:(data?:string)=>void}){
  return <label className="picture-input secondary">{label}
    <input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" disabled={disabled} onChange={async e=>{
      const file=e.target.files?.[0];e.target.value='';
      if(!file)return;
      begin();
      try{finish(await profilePhoto(file,kind));}catch{finish();}
    }}/>
  </label>;
}

export function ArtworkEditor({work,busy,save}:EditorProps & {work:Work}){
  const saved=useContext(ArtworkContext).get(work.id);
  const [draft,set]=useState<Artwork>(saved??{workId:work.id});
  const [processing,wait]=useState(false);
  const [error,report]=useState('');
  const disabled=busy||processing;
  function input(field:'cover'|'backdrop'){
    return <PictureInput label={field==='cover'?'Upload cover':'Upload backdrop'} kind={field==='backdrop'?'wide':work.type==='music'?'square':'cover'}
      disabled={disabled} begin={()=>{wait(true);report('');}} finish={data=>{
        wait(false);
        if(!data)return report('Choose a readable JPG, PNG or WebP under 8 MB.');
        set(current=>({...current,[field]:data,...(field==='cover'&&{variant:undefined})}));
      }}/>;
  }
  return <details className="utility artwork-picker"><summary>Customize artwork</summary>
    <p className="muted">Private to your workspace. Use a wide image for Spotlight and title pages. Images are cropped on this device and included in your backup.</p>
    <ArtworkContext.Provider value={new Map([[work.id,draft]])}>
      <div className="art-sample"><Backdrop work={work}/><Cover work={work}/></div>
    </ArtworkContext.Provider>
    <div className="variants">{Array.from({length:8},(_,variant)=>
      <button type="button" key={variant} aria-label={'Illustrated cover '+(variant+1)} aria-pressed={draft.variant===variant} disabled={disabled}
        onClick={()=>set({...draft,cover:undefined,variant})}><Landscape variant={variant}/></button>)}</div>
    <div className="editor-actions">{input('cover')}{input('backdrop')}
      {(draft.cover||draft.variant!=null)&&<button className="text-button" disabled={disabled} onClick={()=>set({...draft,cover:undefined,variant:undefined})}>Original cover</button>}
      {draft.backdrop&&<button className="text-button" disabled={disabled} onClick={()=>set({...draft,backdrop:undefined})}>Remove backdrop</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
    <div className="editor-actions"><button className="primary" disabled={disabled} onClick={async()=>{
      if(!await save({op:'artwork',artwork:draft},'Private artwork saved.'))report('Could not save artwork. Check the library message and retry.');
    }}>{processing?'Processing…':'Save artwork'}</button>
    <button className="text-button" disabled={disabled} onClick={()=>{set(saved??{workId:work.id});report('');}}>Reset changes</button></div>
  </details>;
}
