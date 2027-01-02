import {z} from 'zod';
import {readOnce} from './connectors.ts';
const total=z.number().nonnegative().finite();
const name=z.string().trim().min(1).max(200);
const rank=z.strictObject({plays:total.int(),minutes:total});
const summary=z.strictObject({
  range:z.union([z.literal(7),z.literal(30),z.literal(90),z.literal(365)]),
  instance:z.literal('local-octo'),user:name,people:z.null(),timeZone:name,
  rollup:z.strictObject({
    days:total.int(),hours:total,plays:total.int(),
    topSongs:z.array(rank.extend({songId:name,title:name,artist:name,album:name.optional()})).max(50),
    topArtists:z.array(rank.extend({name})).max(50),
    perDay:z.array(z.strictObject({day:name,hours:total})).max(365),
  })
});
export type Snapshot=z.infer<typeof summary>;
export type WindowDays=Snapshot['range'];
export type Transport=(days:WindowDays,signal:AbortSignal)=>Promise<unknown>;
function checkTotals({days,perDay,topSongs,topArtists,plays,hours}:Snapshot['rollup'],range:WindowDays){
  if(days>range || perDay.length>days || new Set(perDay.map(d=>d.day)).size!==perDay.length ||
    new Set(topSongs.map(t=>t.songId)).size!==topSongs.length || topSongs.reduce((n,t)=>n+t.plays,0)>plays ||
    new Set(topArtists.map(a=>a.name)).size!==topArtists.length || topArtists.some(a=>a.plays>plays) ||
    hours>25*days || perDay.some(d=>d.hours>25))
    throw Error('Inconsistent report');
}
export async function refreshListening(listener:string,days:WindowDays,read:Transport,signal:AbortSignal){
  const result=summary.parse(await readOnce(s=>read(days,s),signal));
  if(result.user!==listener || result.range!==days)throw Error('Wrong scope');
  checkTotals(result.rollup,days);
  return result;
}

// This is an offline interchange format, never a raw dashboard response.
const alias=z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const fileSchema=summary.extend({
  format:z.literal('tastelog-octo-v1'), scope:z.literal('listener'), recording:z.literal(true),
  instance:alias, user:alias, through:z.iso.date(),
  timeZone:name.refine(zone=>{
    try { new Intl.DateTimeFormat('en',{timeZone:zone}); return true; }
    catch { return false; }
  }),
});
export const listeningFileLimit=256*1024;
export function previewListeningFile(text:string,expected:{instance:string;user:string;range:WindowDays}){
  if(text.length>listeningFileLimit || new TextEncoder().encode(text).length>listeningFileLimit)
    throw Error('Report too large');
  const result=fileSchema.parse(JSON.parse(text));
  const {range,through,timeZone,rollup}=result;
  if(result.instance!==expected.instance || result.user!==expected.user || range!==expected.range)
    throw Error('Wrong scope');
  checkTotals(rollup,range);
  const {days,hours,plays,perDay,topArtists,topSongs}=rollup;
  const end=Date.parse(through);
  if(!days || perDay.length!==days || perDay.some(({day},i)=>
    day!==new Date(end-(days-1-i)*86400000).toISOString().slice(0,10)) ||
    Math.abs(perDay.reduce((n,d)=>n+d.hours,0)-hours)>(days+1)*0.005 ||
    (!plays && (hours || topSongs.length || topArtists.length)))
    throw Error('Inconsistent report');
  // Keep display fields only. Never pass account aliases or provider IDs to the editor.
  return {range,through,timeZone,days,hours,plays,perDay,
    topArtists:topArtists.sort((a,b)=>b.plays-a.plays).map(({name,plays})=>({name,plays})),
    topSongs:topSongs.sort((a,b)=>b.plays-a.plays).map(({title,artist,album,plays})=>({title,artist,album,plays})),
  };
}
export type ListeningPreview=ReturnType<typeof previewListeningFile>;
// Invented values exercise the contract without contacting a music server.
export const demoListener:Transport=async range=>{
  const n={7:1,30:3,90:6,365:12}[range];
  return {instance:'local-octo',user:'demo-listener',range,people:null,timeZone:'UTC',rollup:{
    days:Math.min(range,90),hours:2*n,plays:30*n,
    topSongs:['Night Crossing','Midsummer','The Long Way'].map((title,i)=>({title,songId:'demo'+i,artist:['Elin Gray','Nora Blue','Elin Gray'][i],plays:[12,10,8][i]*n,minutes:[48,40,32][i]*n})),
    topArtists:[{name:'Elin Gray',plays:20*n,minutes:80*n},{name:'Nora Blue',plays:10*n,minutes:40*n}],
    perDay:[1,3,2,4,1,5,4].map((v,i)=>({day:'Day '+(i+1),hours:v*n/10}))
  }};
};
