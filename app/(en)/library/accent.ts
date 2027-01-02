import {useEffect,useEffectEvent,useState,type CSSProperties} from 'react';
import type {Accent,Preferences} from '../../../lib/library/preferences';
import type {EditorProps} from './library-settings';

export type Tint = {scope:'workspace'|'profile'; accent:Accent};
export type PickAccent = (choice:Tint)=>void;

// Preserve the chosen color in the picker. Lift dark swatches for text on dark surfaces.
export function accentStyle(color?:Accent): CSSProperties|undefined {
  if(!color?.startsWith('#'))return;
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  const linear=(n:number)=>n<=10?n/3294.6:((n/255+0.055)/1.055)**2.4;
  const luminance=()=>0.2126*linear(rgb[0])+0.7152*linear(rgb[1])+0.0722*linear(rgb[2]);
  for(let i=0;i<12&&luminance()<0.26;i++){
    rgb.forEach((c,j)=>{rgb[j]=Math.round(c+(255-c)*.12);});
  }
  return {'--brass':luminance()>=.26?'rgb('+rgb.join(',')+')':'#eee'} as CSSProperties;
}

export function useAccents({busy,save}:EditorProps,prefs:Preferences|undefined,owner:boolean) {
  const [queue,setQueue]=useState<Tint[]>([]);
  const choose:PickAccent=choice=>setQueue(pending=>[...pending.filter(p=>p.scope!==choice.scope),choice]);
  const pending=queue[0];
  const flush=useEffectEvent(async (choice:Tint)=>{
    const saved=choice.scope==='workspace'?prefs?.accent:prefs?.draft?.accent??prefs?.profileAccent;
    if(owner&&choice.accent!==saved){
      await save({op:'accent',...choice},choice.scope==='profile'?'Profile accent saved privately.':'Workspace accent saved.');
    }
    setQueue(current=>current.filter(item=>item!==choice));
  });
  useEffect(()=>{
    if(!pending||busy||!owner)return;
    const timer=setTimeout(()=>void flush(pending),450);
    return ()=>clearTimeout(timer);
  },[pending,busy,owner]);
  return {choose,live:queue.at(-1)};
}
