import {catalogId} from './harbor-link.ts';

const types=['movie','series'];
export const screenManifest={
  id:'app.tastelog.quickadd',version:'1.0.0',name:'TasteLog Quick Add',
  description:'Open a private title review in your browser. No playback or automatic saves.',
  resources:[{name:'stream',types,idPrefixes:['tt','tmdb:','mal:']}],types,catalogs:[],
};

// This add-on translates a catalog ID into an owner preview. It never reads a
// session, calls a provider, or exposes whether a title exists in the library.
export function screenAction(origin:string,type:string,video:string){
  const match=/^(tt\d{7,10}|tmdb:(?:movie|tv):[1-9]\d{0,9}|mal:[1-9]\d{0,9})(?::([1-9]\d{0,4}):([1-9]\d{0,5}))?$/.exec(video);
  if(!match || (match[2] && (type!=='series'||Number(match[2])>10000||Number(match[3])>100000)))return [];
  const hint=catalogId(type,match[1]);
  if(!hint)return [];
  const params=new URLSearchParams(hint);
  if(match[2]){params.set('season',match[2]);params.set('episode',match[3]);}
  return [{name:'TasteLog',title:'Quick Add · Review in browser',
    externalUrl:origin+'/admin/library?'+params,behaviorHints:{notWebReady:true}}];
}
