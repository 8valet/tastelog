import { detailHint } from './harbor-link.ts';
import { z } from 'zod';
import { mediaByType, types } from './media.ts';
import { measure } from './books.ts';
import { searchKey } from './text.ts';
import type { Command, DiaryEvent, LibraryRecord, Work } from './model.ts';

const providers = {movies:'tmdb',tv:'tmdb',anime:'mal',comics:'mal',games:'igdb',books:'openlibrary',music:'musicbrainz'} as const;
const integer = (max:number)=>z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(z.number().max(max));
const payload = z.object({
  type:z.enum(types),provider:z.enum(['imdb','tmdb','mal','igdb','openlibrary','musicbrainz']),
  externalId:z.string().max(64), title:z.string().trim().min(1).max(500).optional(),
  year:integer(2200).refine(v=>v>=1800).optional(), season:integer(10000).optional(),episode:integer(100000).optional(),
  artwork:z.string().regex(/^\/library\/[a-zA-Z0-9_-]{1,90}\.(png|webp|jpg)$/).optional(),
  entity:z.enum(['recording','release','release-group','artist']).optional(),
}).strict().refine(v=>(v.provider==='imdb'?mediaByType[v.type].group==='Watch':providers[v.type]===v.provider) && (!(v.season || v.episode) || mediaByType[v.type].episodic)
  && (v.type==='music' ? !!v.entity && z.uuid().safeParse(v.externalId).success :
    !v.entity && (v.provider==='imdb'? /^tt\d{7,10}$/.test(v.externalId): v.type==='books' ? /^OL\d{1,14}M$/.test(v.externalId) : /^[1-9]\d{0,9}$/.test(v.externalId))));
export type QuickHint = z.infer<typeof payload>;

// A link is untrusted metadata. Extract identifiers locally, never fetch the submitted URL.
export function parseQuickLink(params:URLSearchParams):QuickHint|null {
  if (params.toString().length>5000 || new Set(params.keys()).size!==params.size) return null;
  const {quickAdd,category,...rest}=Object.fromEntries(params);
  if (!quickAdd || 'type' in rest || 'provider' in rest) return null;
  const detail=detailHint(quickAdd);
  if(detail){
    if(params.size!==1)return null;
    const {quickAdd:provider,category:type,...fields}=detail;
    return payload.safeParse({...fields,type,provider}).data ?? null;
  }
  if (quickAdd.startsWith('https://')) {
    if (category || 'externalId' in rest || 'entity' in rest) return null;
    const match=/^https:\/\/(?:(?:www\.)?themoviedb\.org\/(movie|tv)\/(\d+)(?:-[\w-]+)?|myanimelist\.net\/(anime|manga)\/(\d+)(?:\/[\w-]+)?|openlibrary\.org\/books\/(OL\d+M)|musicbrainz\.org\/(release|recording|release-group|artist)\/([a-fA-F0-9-]+))\/?$/.exec(quickAdd);
    if (!match) return null;
    const [,screen,id,mal,mid,book,entity,music]=match;
    const type=screen ? (screen==='tv'?'tv':'movies') : mal ? (mal==='anime'?'anime':'comics') : book?'books':'music';
    return payload.safeParse({...rest,type,provider:providers[type],externalId:id||mid||book||music,...(entity && {entity})}).data ?? null;
  }
  return payload.safeParse({...rest,type:category,provider:quickAdd}).data ?? null;
}

export function matchesHint(w:Work,h:QuickHint) {
  if (w.type!==h.type) return false;
  if (h.provider==='imdb') return w.id==='manual:imdb:'+h.type+':'+h.externalId || w.sourceUrl.replace(/\/$/,'')==='https://www.imdb.com/title/'+h.externalId;
  if (w.book) return w.book.openLibrary?.edition===h.externalId;
  if (w.music) return w.music.musicBrainz?.entity===h.entity && w.music.musicBrainz?.id.toLowerCase()===h.externalId.toLowerCase();
  return w.provider===h.provider && w.providerId===h.externalId;
}

export function similarWorks(works:Work[],candidate:Work) {
  // Compare punctuation, alternate spacing and trailing release years. Never merge automatically.
  const forms=(title:string)=>{
    const normal=searchKey(title);
    const base=searchKey(title.replace(/\s*\((?:19|20)\d\d\)\s*$/,'')).replace(/^(?:a|an|the) /,'').replaceAll(' ','');
    return base.length>=4?[normal,base]:[normal];
  };
  const keys=new Set([candidate.title,...candidate.aliases??[]].flatMap(forms).filter(Boolean));
  return works.filter(w=>w.id!==candidate.id &&
    (w.type===candidate.type || (mediaByType[w.type].group==='Watch' && mediaByType[candidate.type].group==='Watch')) &&
    (!w.music || !candidate.music || (w.music.kind===candidate.music.kind &&
      w.music.credits.join().toLowerCase()===candidate.music.credits.join().toLowerCase())) &&
    ([w.title,...w.aliases??[]].some(t=>forms(t).some(form=>keys.has(form))) ||
      (candidate.book?.isbn && w.book?.isbn===candidate.book.isbn)));
}

export function diaryLabel(w:Work,e:DiaryEvent) {
  if (e.kind==='episodes') return 'S'+e.season+' · E'+e.episodeFrom+(e.episodeTo!==e.episodeFrom?'–'+e.episodeTo:'');
  if (e.kind==='season') return 'Season '+e.season;
  const label=e.kind==='session' ? 'Session'+(e.minutes?' · '+e.minutes+' min':'') : mediaByType[w.type].diaryVerb;
  return label+(e.playthrough?' · Run '+e.playthrough:'');
}

export function stepFor(work:Work,r:LibraryRecord,date:string,id:string):{label:string;command:Command}|null {
  if (r.status!=='active') return null;
  const event={id,workId:work.id,date,season:r.season,rating:null,review:'',spoiler:false,
    episodeFrom:null,episodeTo:null,visibility:'private' as const};
  const log={op:'log',work,updateRating:false,privateStep:true} as const;
  if (mediaByType[work.type].episodic && r.episodes<100000 && !(work.type==='anime' && work.episodes && r.episodes>=work.episodes)) {
    const n=r.episodes+1;
    return {label:'Watched S'+r.season+' E'+n,command:{...log,event:{...event,kind:'episodes',episodeFrom:n,episodeTo:n}}};
  }
  if (work.music && work.music.kind!=='artist')
    return {label:'Listened again',command:{...log,event:{...event,kind:'listen'}}};
  if (work.type==='comics' && (r.chapter??0)<1000000)
    return {label:'Read chapter '+((r.chapter??0)+1),command:{op:'advance-chapter',workId:work.id,chapter:(r.chapter??0)+1}};
  if (work.book) {
    const {unit,total}=measure(work);
    const current=r.reading?.position?.value??0;
    const n=Math.min(total??100000000,current+(unit==='seconds'?60:1));
    if(n<=current)return null;
    return {label:unit==='pages'?'Read page '+n:unit==='seconds'?(n-current===60?'+1 minute':'+'+(n-current)+' seconds'):'+1%',
      command:{op:'reading',workId:work.id,reading:{position:{unit,value:n},quotes:r.reading?.quotes??[]}}};
  }
  return null;
}
