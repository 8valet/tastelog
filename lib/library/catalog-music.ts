import { z } from 'zod';
import { mbEntity, mbLink, type MusicLink } from './music.ts';

export type MusicMatch = {link:MusicLink; title:string; credits:string[]; date?:string; country?:string};
export const musicQuery = z.object({entity:mbEntity,q:z.string().trim().min(2).max(200)}).strict();
const credit = z.object({name:z.string().optional(),artist:z.object({name:z.string()}).optional()});
const item = z.object({
  id:z.uuid(), name:z.string().optional(), title:z.string().optional(),
  'artist-credit':z.array(credit).max(40).optional(), 'release-group':z.object({id:z.uuid()}).optional(),
  date:z.string().max(10).optional(), 'first-release-date':z.string().max(10).optional(), country:z.string().max(3).optional(),
});

export function musicMatches(entity:MusicLink['entity'],payload:unknown) {
  const rows=z.record(z.string(),z.unknown()).parse(payload)[entity+'s'];
  const matches:MusicMatch[]=[];
  for (const row of z.array(z.unknown()).parse(rows).slice(0,8)) {
    const parsed=item.safeParse(row);
    if (!parsed.success) continue;
    const data=parsed.data;
    const title=(entity==='artist' ? data.name : data.title)?.trim();
    if (!title || title.length>500) continue;
    const credits=(data['artist-credit'] ?? []).map(c=>(c.name ?? c.artist?.name ?? '').trim());
    if (entity!=='artist' && (!credits.length || credits.some(c=>!c || c.length>300))) continue;
    const link=mbLink.parse({entity,id:data.id,...(entity==='release' && data['release-group'] && {group:data['release-group'].id})});
    matches.push({link,title,credits,date:data.date ?? data['first-release-date'],country:data.country});
  }
  return matches;
}

export class MusicBusy extends Error {}
export function createMusicCatalog(contact:()=>string, transport:typeof fetch=fetch) {
  const available=()=>z.email().max(180).safeParse(contact()).success;
  let next=0;
  return {available, async search(input:z.infer<typeof musicQuery>){
    if (!available()) throw new Error('MusicBrainz is disabled.');
    const {entity,q}=musicQuery.parse(input);
    const now=Date.now();
    if(now<next) throw new MusicBusy('Please wait '+Math.ceil((next-now)/1000)+' seconds before searching again.');
    next=now+1100;
    const url=new URL('https://musicbrainz.org/ws/2/'+entity);
    url.search=new URLSearchParams({query:q,fmt:'json',limit:'8'}).toString();
    const response=await transport(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),
      headers:{'User-Agent':'TasteLog/1.0 ( '+contact()+' )',Accept:'application/json'}});
    if ([429,503].includes(response.status)) {
      const wait=Math.max(60,Number(response.headers.get('retry-after'))||0);
      next=Date.now()+wait*1000;
      throw new MusicBusy('MusicBrainz is busy. Please wait '+wait+' seconds.');
    }
    if(!response.ok) throw new Error('Search failed.');
    return musicMatches(entity,await response.json());
  }};
}
export const musicCatalog=createMusicCatalog(()=>process.env.MUSICBRAINZ_CONTACT?.trim() ?? '');
