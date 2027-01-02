import { requestUrl } from './harbor-link.ts';
import type { MediaType } from './media.ts';
export const capabilities=['metadata','launch','quick-add','watchlist','progress','listening','history','connect','disconnect'] as const;
type Capability=typeof capabilities[number];
export type Connector={
  name:string;
  media:readonly MediaType[];
  supported:readonly Capability[];
  simulated:readonly Capability[];
};
export const harbor:Connector={
  name:'Harbor', media:['movies','tv','anime'],supported:['launch','quick-add'],simulated:['watchlist']
};
export const octo:Connector={
  name:'Octo',media:['music'],supported:[],simulated:['connect','listening','disconnect']
};
export function capability(provider:Connector,type:MediaType,action:Capability,granted:boolean){
  if(!granted || !provider.media.includes(type)) return 'off';
  if(provider.supported.includes(action))return 'available';
  return provider.simulated.includes(action)?'simulation':'off';
}
// An uncertain write is never retried automatically.
export async function readOnce<T>(read:(signal:AbortSignal)=>Promise<T>,signal:AbortSignal){
  const scope=AbortSignal.any([signal,AbortSignal.timeout(6000)]);
  scope.throwIfAborted();
  const result=await read(scope);
  scope.throwIfAborted();
  return result;
}

import type {Work} from './model.ts';
type HarborWork=Pick<Work,'provider'|'providerId'|'sourceUrl'|'type'>;
function harborTarget(w:HarborWork){
  if(!harbor.media.includes(w.type))return;
  const kind:'movie'|'series'=w.type==='movies'?'movie':'series';
  const imdb=/^https:\/\/www\.imdb\.com\/title\/(tt\d{7,10})\/?$/.exec(w.sourceUrl);
  let id=imdb?.[1];
  if(!id && /^[1-9]\d{0,9}$/.test(w.providerId)){
    if(w.provider==='tmdb' && w.type!=='anime')id='tmdb:'+(w.type==='movies'?'movie':'tv')+':'+w.providerId;
    if(w.provider==='mal' && w.type==='anime')id='mal:'+w.providerId;
  }
  if(id)return {type:kind,id};
}
export function harborDetail(w:HarborWork,scheme:'harbor'|'stremio'|'web'|'legacy'='stremio'){
  const target=harborTarget(w);
  if (!target) return;
  const prefix={harbor:'harbor://',stremio:'stremio:///',web:'https://web.stremio.com/#/',legacy:'stremio://'}[scheme];
  return prefix+'detail/'+target.type+'/'+encodeURIComponent(target.id);
}
export function harborWatchlist(w:HarborWork & Pick<Work,'title'>){
  const target=harborTarget(w);
  if(target)return requestUrl({...target,name:w.title});
}
export function simulateAdd(previous:readonly string[],id:string){
  return previous.includes(id)?previous:[...previous,id];
}
