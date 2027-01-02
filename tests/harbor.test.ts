import {screenAction,screenManifest} from '../lib/library/screen-addon.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {harborDetail,harborWatchlist} from '../lib/library/connectors.ts';
import {parseQuickLink} from '../lib/library/quick-add.ts';
import {quickAddUrl,readQuickAdd,readRequest,reviewWatchlist, type HarborEntry} from '../lib/library/harbor-link.ts';

const origin='https://library.test';
const work={type:'movies',provider:'manual',providerId:'',sourceUrl:'https://www.imdb.com/title/tt1234567/',title:'Salt & Light + ضوء'} as const;
const raw=harborWatchlist(work)!;
const parse=(quickAdd:string)=>parseQuickLink(new URLSearchParams({quickAdd}));

test('Harbor anime hints keep an explicit film a movie on the way back',()=>{
  const link=quickAddUrl(origin,'movie','tt1234567',work.title,true)!;
  const hint=parseQuickLink(new URL(link).searchParams);
  assert.equal(hint?.type,'movies');
  const film={...work,type:hint!.type};
  assert.equal(harborDetail(film,'harbor'),'harbor://detail/movie/tt1234567');
  assert.equal(readRequest(harborWatchlist(film)!)?.type,'movie');
  const series=quickAddUrl(origin,'series','tt1234567',work.title,true)!;
  assert.equal(parseQuickLink(new URL(series).searchParams)?.type,'anime');
});

test('Harbor round trips preserve catalog namespaces and encoded names',()=>{
  const fixtures=[
    [work,'tt1234567','imdb','tt1234567'],
    [{...work,sourceUrl:'',type:'tv',provider:'tmdb',providerId:'321'},'tmdb:tv:321','tmdb','321'],
    [{...work,sourceUrl:'',type:'anime',provider:'mal',providerId:'44'},'mal:44','mal','44'],
  ] as const;
  for(const [item,id,provider,externalId] of fixtures){
    const entry=readRequest(harborWatchlist(item)!)!;
    assert.deepEqual(entry,{id,type:item.type==='movies'?'movie':'series',name:item.title});
    const link=quickAddUrl(origin,entry.type,id,entry.name,item.type==='anime')!;
    assert.deepEqual(readQuickAdd(origin,link),{category:item.type,provider,externalId,title:item.title});
    assert.deepEqual(parseQuickLink(new URL(link).searchParams),{type:item.type,provider,externalId,title:item.title});
    assert.deepEqual(parse(harborDetail(item)!),{type:item.type,provider,externalId});
    const community=harborDetail(item,'harbor')!;
    assert.equal(community,'harbor://detail/'+entry.type+'/'+encodeURIComponent(id));
    assert.deepEqual(parse(community),{type:item.type,provider,externalId});
  }
  assert.deepEqual(parse('https://web.stremio.com/#/detail/series/tmdb%3Atv%3A321/tmdb%3Atv%3A321%3A2%3A4'),
    {provider:'tmdb',type:'tv',externalId:'321',season:2,episode:4});
  assert.match(quickAddUrl(origin,'series','tt1234567','Test',true)!,/category=anime/);
});

test('Harbor only opens a canonical Quick Add preview on the configured origin',()=>{
  const preview=quickAddUrl(origin,'series','tt1234567',work.title,true)!;
  assert.equal(readQuickAdd(origin,preview)?.category,'anime');
  for(const address of [preview+'&callback=x',preview+'#redirect',preview+'&category=tv',preview.replace(origin,'https://outside.test'),
    preview.replace('/admin/library','/library'),preview.replace('imdb','mal'),preview.replace('tt1234567','1234567'),
    preview.replace('anime','books'),preview.replace('title=','title=%0A'),'bad link']) {
    assert.equal(readQuickAdd(origin,address),null,address);
  }
  assert.equal(readQuickAdd(undefined,preview),null);
});

for (const variant of ['community','harbor']) {
  test('Harbor companion '+variant+' patch handles consent and synthetic round trips',()=>{
    const verifier=fileURLToPath(new URL('../companion/harbor/verify.mjs',import.meta.url));
    const result=execFileSync(process.execPath,[verifier,'--fixture='+variant],{encoding:'utf8'});
    assert.match(result,/PASS/);
  });
}

test('Harbor rejects conflicting identifiers, injected fields, unknown catalogs and callbacks',()=>{
  for(const invalid of ['harbor://list/name/1','harbor://profile','harbor://detail/movie/tt1234567?token=secret','harbor://mal','harbor://together','harbor://tastelog/watchlist/v1'])assert.equal(parse(invalid),null);
  for(const path of ['movie/mal:1','series/tmdb:movie:4','series/tt1234567/tt1234567:0:2',
    'series/tt1234567/tt9876543:1:2','series/:1','movie/%FF','series/kitsu:1','movie/tt1234567?key=1',
    'movie/tt1234567/tt1234567:1:1','movie/tt1234567%2Ffoo','series/tt1234567/tt1234567:99999:1']){
    assert.equal(parse('stremio://detail/'+path),null,path);
  }
  assert.equal(parse('https://web.stremio.com.example.test/#/detail/movie/tt1234567'),null);
  for(const link of [raw.replace('tastelog-harbor://','harbor://tastelog/'),raw+'&id=tt1234567',raw+'&callback=x',raw+'#junk',raw+'%0A',raw+'%E2%80%AE',raw+'%FF',raw.replace('v1','v2')])
    assert.equal(readRequest(link),null);
  for(const target of ['file:///tmp','https://a:b@example.test','http://example.test',origin+'/foo',origin+'?next=x',undefined])
    assert.equal(quickAddUrl(target,'movie','tt1234567','Test',false),null);
  assert.equal(harborWatchlist({...work,title:'do\nthis'}),null);
  assert.equal(harborWatchlist({...work,type:'games'}),undefined);
});

test('Harbor review refuses profile changes, never toggles or retries, and checks membership again after consent',async()=>{
  const entries=new Set<string>();
  let prompts=0, writes=0;
  const port={profile:()=>'primary',has:(id:string)=>entries.has(id),confirm:async()=>{prompts++;return true;},
    insert:(entry:HarborEntry)=>{writes++;entries.add(entry.id);return true;}};
  assert.equal(await reviewWatchlist(raw+'#oops',port),'invalid');
  assert.equal(await reviewWatchlist(raw,{...port,profile:()=>null}),'restricted');
  assert.equal(await reviewWatchlist(raw,{...port,confirm:async()=>false}),'cancelled');
  let owner='one';
  assert.equal(await reviewWatchlist(raw,{...port,profile:()=>owner,confirm:async()=>{owner='two';return true;}}),'restricted');
  assert.equal(await reviewWatchlist(raw,{...port,confirm:async()=>{entries.add('tt1234567');return true;}}),'present');
  entries.clear();
  assert.equal(writes,0);
  assert.equal(prompts,0);
  assert.equal(await reviewWatchlist(raw,port),'added');
  assert.equal(await reviewWatchlist(raw,port),'present');
  assert.equal(writes,1);
  assert.equal(prompts,1);
  entries.clear();
  assert.equal(await reviewWatchlist(raw,{...port,insert:()=>{writes++;throw new Error('quota');}}),'uncertain');
  assert.equal(writes,2);
  assert.equal(await reviewWatchlist(raw,{...port,insert:()=>false}),'uncertain');
  assert.equal(await reviewWatchlist(raw,{...port,insert:()=>true}),'uncertain');
  assert.equal(await reviewWatchlist(raw,{...port,profile:()=>owner,insert:(entry)=>{
    entries.add(entry.id);
    owner='three';
    return true;
  }}),'uncertain');
});

test('An installed Quick Add action sends only validated identifiers to an owner preview',()=>{
  assert.deepEqual(screenManifest.catalogs,[]);
  for (const [kind,id,type] of [['movie','tt1234567','movies'],['series','tmdb:tv:42:2:3','tv'],['series','mal:8:1:4','anime']]) {
    const [action]=screenAction(origin,kind,id);
    const url=new URL(action.externalUrl);
    assert.equal(url.origin,origin);
    assert.equal(url.pathname,'/admin/library');
    const hint=parseQuickLink(url.searchParams);
    assert.equal(hint?.type,type);
    assert.equal(hint?.episode,type==='anime'?4:type==='tv'?3:undefined);
  }
  for(const id of ['tt1234567/anything','tmdb:movie:45','tt1234567:0:2','mal:44:2:100001','tt1234567?token=abc','tt1234567:1:2:3'])
    assert.deepEqual(screenAction(origin,'series',id),[]);
  assert.deepEqual(screenAction(origin,'movie','tt1234567:1:2'),[]);
  assert.deepEqual(parse('stremio:///detail/movie/tt1234567/tt1234567'),parse('stremio://detail/movie/tt1234567'));
  assert.equal(harborDetail(work,'web'),'https://web.stremio.com/#/detail/movie/tt1234567');
  assert.equal(parse('stremio:///detail/movie/tt1234567?autoPlay=true'),null);
});
