import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseMal} from '../lib/library/mal-import.ts';
import {capabilities,capability,harbor,octo,readOnce} from '../lib/library/connectors.ts';

test('MyAnimeList reads only direct text fields and rejects malformed or ambiguous entries',()=>{
  const xml=(title:string)=>'<myanimelist><myinfo>Ignore me</myinfo><anime><series_title>'+title+
    '</series_title><my_status>Watching</my_status><my_score>7</my_score><my_watched_episodes>4</my_watched_episodes></anime></myanimelist>';
  const [row]=parseMal(xml('Clouds &amp; <![CDATA[Rain]]>'));
  assert.equal(row.title,'Clouds & Rain');
  assert.equal(row.rating,3.5);
  assert.equal(row.progress,4);
  assert.equal(row.review,'');
  for(const bad of [xml('<extra>Nested</extra>'),xml('First</series_title><series_title>Second'),
    xml('Broken').slice(0,-1),xml('Unknown &unlisted;'),xml('Wrong').replace('myanimelist','list')]){
    assert.throws(()=>parseMal(bad),/valid MyAnimeList/);
  }
});

test('Preferences never grant an unsupported capability',async()=>{
  for(const action of capabilities)assert.equal(capability(harbor,'movies',action,false),'off');
  assert.equal(capability(harbor,'games','launch',true),'off');
  assert.equal(capability(harbor,'movies','watchlist',true),'simulation');
  assert.equal(capability(octo,'music','listening',true),'simulation');
  await assert.rejects(readOnce(async()=>1,AbortSignal.abort()));
});

import {harborDetail,simulateAdd} from '../lib/library/connectors.ts';
import {parseQuickLink} from '../lib/library/quick-add.ts';
test('Harbor detail references are scoped and adding twice cannot remove an item',()=>{
  const ref={provider:'tmdb',type:'tv',providerId:'321',sourceUrl:''} as const;
  assert.equal(harborDetail(ref),'stremio:///detail/series/tmdb%3Atv%3A321');
  assert.equal(harborDetail({...ref,providerId:'12/other'}),undefined);
  assert.equal(parseQuickLink(new URLSearchParams('quickAdd=imdb&category=tv&externalId=tt1234567'))?.type,'tv');
  assert.deepEqual(simulateAdd(simulateAdd([],'one'),'one'),['one']);
});

import {demoListener,refreshListening,previewListeningFile,listeningFileLimit} from '../lib/library/listener.ts';
import {readFileSync} from 'node:fs';
const listenerExample=JSON.parse(readFileSync(new URL('../public/library/octo-example.json',import.meta.url),'utf8'));
const expectedScope={instance:'studio',user:'river',range:7} as const;
test('Octo file preview keeps only ranked display fields and replaces the snapshot',()=>{
  const file=structuredClone(listenerExample);
  file.rollup.topSongs.reverse();
  file.rollup.topArtists.reverse();
  const text=JSON.stringify(file);
  const report=previewListeningFile(text,expectedScope);
  assert.equal(report.topSongs[0].title,'Quiet Bridge');
  assert.equal(report.topArtists[0].name,'The Paper Sea');
  assert.equal(report.plays,12);
  assert.deepEqual(previewListeningFile(text,expectedScope),report);
  assert.doesNotMatch(JSON.stringify(report),/studio|river|songId|minutes|people/);
});
test('Octo file rejects other listeners, broader scopes, mismatched windows and invalid aggregates',()=>{
  const {rollup}=listenerExample;
  const invalid=[
    {user:'different'},{instance:'other'},{scope:'admin'},{people:[]},{recording:false},{range:30},
    {through:'2026-01-08'},{timeZone:'unknown/time-zone'},{token:'unexpected'},
    ...[{plays:11},{hours:99},{days:8},{days:6},{perDay:rollup.perDay.slice(1)},
      {topSongs:[{...rollup.topSongs[0],audio:'unexpected'}]},
      {topSongs:[rollup.topSongs[1],rollup.topSongs[1]]},
      {topArtists:[rollup.topArtists[1],rollup.topArtists[1]]},
      {topArtists:[{...rollup.topArtists[1],plays:100}]},
    ].map(change=>({rollup:{...rollup,...change}}))
  ];
  for(const patch of invalid)assert.throws(()=>previewListeningFile(JSON.stringify({...listenerExample,...patch}),expectedScope));
  assert.throws(()=>previewListeningFile(' '.repeat(listeningFileLimit)+JSON.stringify(listenerExample),expectedScope));
});
test('Listener scope is mandatory and refresh replaces rather than accumulating',async()=>{
  const signal=new AbortController().signal;
  const first=await refreshListening('demo-listener',7,demoListener,signal);
  assert.deepEqual(first,await refreshListening('demo-listener',7,demoListener,signal));
  await assert.rejects(refreshListening('other',7,demoListener,signal));
  await assert.rejects(refreshListening('demo-listener',7,async()=>({...first,people:[]}),signal));
  await assert.rejects(refreshListening('demo-listener',7,async()=>{throw Error('revoked');},signal));
});

import {memories,previousPeriod} from '../lib/library/memories.ts';
import {emptyState,applyCommand,publishState,type Work} from '../lib/library/model.ts';
test('Recaps distinguish repeats, episodes, game sessions, pages and track plays from album plays',()=>{
  let s=emptyState();
  for(const [i,type] of (['tv','games','books','music','music'] as const).entries()){
    const w:Work={id:'manual:'+i,type,title:'Synthetic '+i,genres:['Road'],summary:'',poster:'',sourceUrl:'',provider:'manual',providerId:'',year:null,seasons:null,episodes:null,
      ...(type==='books'&&{book:{authors:['Mira']},format:'Print'}),...(type==='music'&&{music:{kind:'track',credits:['Ada']}})};
    if(i===4)w.id='manual:3';
    const event={id:'event:'+i,workId:w.id,date:'2025-01-03',kind:type==='tv'?'episodes':type==='games'?'session':type==='music'?'listen':'completion',
      season:1,episodeFrom:i===0?2:null,episodeTo:i===0?4:null,visibility:'public',rating:null,review:'',spoiler:false,
      ...(type==='games'&&{minutes:42}),...(type==='books'&&{pagesRead:30})};
    s=applyCommand(s,{op:'log',work:w,event,updateRating:false},'add'+i);
  }
  const report=memories(s,'2025-01',['tv','games','books','music']);
  assert.deepEqual([report.unique,report.total,report.repeat,report.episodes,report.minutes,report.pages,report.tracks,report.albums],[4,5,1,3,42,30,2,0]);
  assert.equal(previousPeriod('2025-01'),'2024-12');
  assert.doesNotMatch(JSON.stringify(publishState(s)),/pagesRead|minutes/);
});

import {recommend} from '../lib/library/recommend.ts';
import {restoredLibrary} from '../lib/library/backup.ts';

const sample:Work={id:'manual:garden',type:'movies',title:'Silent Garden',genres:['Comedy'],summary:'',poster:'',sourceUrl:'',provider:'manual',providerId:'',year:null,seasons:null,episodes:null};
test('Time budgets exclude missing estimates and recommendations honor category visibility',()=>{
  let s=applyCommand(emptyState(),{op:'save',work:sample,patch:{status:'backlog'}},'plan');
  const picks=()=>recommend(s,['movies'],'Relaxing',30,'',Date.now());
  assert.equal(picks().length,0);
  s=applyCommand(s,{op:'edit',workId:sample.id,patch:{duration:30}},'estimate');
  assert.equal(picks().length,1);
  s=applyCommand(s,{op:'workspace',visibleTypes:['games'],sections:['continue']},'hide');
  assert.equal(picks().length,0);
});

test('Private recovery clears public picks and recaps and rejects changed preview counts',()=>{
  let s=applyCommand(emptyState(),{op:'save',work:sample,patch:{visibility:'public'}},'add');
  const defining=[sample.id];
  s=applyCommand(s,{op:'identity',defining,targets:[]},'picks');
  s=applyCommand(s,{op:'profile-publish',profile:{name:'Fern',bio:''}},'publish');
  s=applyCommand(s,{op:'share-picks',defining},'share');
  s=applyCommand(s,{op:'log',work:sample,event:{id:'event:watch',workId:sample.id,date:'2026-01-01',kind:'watch',season:1,episodeFrom:null,episodeTo:null,visibility:'public',rating:null,review:'',spoiler:false},updateRating:false},'watch');
  const card={period:'2026',categories:['movies'],entries:1,titles:1};
  assert.throws(()=>applyCommand(s,{op:'share-recap',card:{...card,titles:9}},'tamper'));
  s=applyCommand(s,{op:'share-recap',card},'publish-card');
  assert.deepEqual(publishState(s).publishedProfile?.recap,card);
  assert.deepEqual(publishState(s).publishedProfile?.defining,defining);
  const restored=restoredLibrary(s,false);
  assert.equal(publishState(restored).publishedProfile,undefined);
  assert.deepEqual(restored.preferences?.defining,defining);
  assert.equal(publishState(restored).works.length,0);
});

test('Removing a member discards the old caption even after the member is added back',()=>{
  let s=applyCommand(emptyState(),{op:'save',work:sample,patch:{}},'add');
  const list={id:'list:one',name:'Winter',description:'',visibility:'public',workIds:[sample.id]};
  s=applyCommand(s,{op:'list',list:{...list,captions:[{workId:sample.id,text:'Winter rain'}]}},'caption');
  s=applyCommand(s,{op:'list',list:{...list,workIds:[]}},'remove');
  s=applyCommand(s,{op:'list',list},'again');
  assert.doesNotMatch(JSON.stringify(publishState(s)),/Winter rain/);
});

import {parseTransfer,reviewRows} from '../lib/library/transfer.ts';
test('CSV previews, duplicate refusal and dated reviews preserve existing records and private defaults',()=>{
  const films=parseTransfer('Name,Year,Watched Date,Rating,Review\r\n"Moon, Land",2021,2024-01-30,4.5,"A ""moon""\nshot"','games');
  const books=parseTransfer('Title,Author,Exclusive Shelf,Date Read,My Rating\nWinter,A Writer,read,2023/03/04,0','movies');
  const rows=[...films,...books];
  const s=applyCommand(emptyState(),{op:'transfer',rows},'batch');
  assert.deepEqual(s.events.map(e=>e.review),['A "moon"\nshot','']);
  assert.equal(s.works[1].book?.authors[0],'A Writer');
  assert.equal(s.records[1].rating,null);
  assert.equal(publishState(s).works.length,0);
  assert.ok(reviewRows(emptyState(),[...rows,...rows])[2].issue);
  assert.throws(()=>applyCommand(s,{op:'transfer',rows},'twice'));
  assert.throws(()=>parseTransfer('Title,Rating\nUnknown,6','movies'));
  assert.throws(()=>parseTransfer('Title\n"broken','movies'));
  assert.equal(s.records.length,2);
});

import {libraryInsights} from '../lib/library/insights.ts';
test('Activity uses inclusive calendar dates, filters categories and separates ratings from events',()=>{
  const rows=parseTransfer('Title,Watched Date,Rating\nTest,2024-02-29,4\nPrior,2024-02-28,5','movies');
  const state=applyCommand(emptyState(),{op:'transfer',rows},'insights');
  state.events.push({...state.events[0],id:'again',date:null,minutes:20});
  const result=libraryInsights(state,'2024-05-22','movies');
  assert.deepEqual(result.days[0],{date:'2024-02-29',count:1});
  assert.equal(result.days.filter(d=>d.count).length,1);
  assert.equal(result.frequent[0].count,2);
  assert.equal(result.mean,'4.5');
  assert.equal(result.minutes,20);
  assert.equal(libraryInsights(state,'2024-05-22','books').total,0);
});

import {reminder,upcoming} from '../lib/library/calendar.ts';
test('Private release dates never publish and calendar titles cannot create fields',()=>{
  const s=applyCommand(emptyState(),{op:'save',work:sample,patch:{visibility:'public',releaseDate:'2028-09-01'}},'one');
  assert.equal(upcoming(s,'2028-09-01','').length,1);
  assert.equal(upcoming(s,'2028-09-02','').length,0);
  assert.ok(!JSON.stringify(publishState(s)).includes('releaseDate'));
  const data=reminder('Test, title;\r\nATTENDEE:example'+ '🐈'.repeat(60),'2028-09-01','abc',new Date());
  assert.doesNotMatch(data,/\r\nATTENDEE/);
  assert.ok(data.includes('Test\\, title\\;'));
  assert.ok(data.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
});

test('History matching requires consent and never edits existing titles, visibility or repeated dates',()=>{
  const [row]=parseTransfer('Name,Year,Watched Date,Rating\nRain,2022,2025-01-01,4','movies');
  const first=applyCommand(emptyState(),{op:'transfer',rows:[row]},'start');
  const id=first.works[0].id;
  const state=applyCommand(first,{op:'edit',workId:id,patch:{visibility:'public',notes:'Keep'}},'public');
  const repeat={...row,date:'2025-01-02',rating:2,review:'Invisible'};
  const command={op:'transfer',rows:[repeat],history:true};
  assert.throws(()=>applyCommand(state,{...command,history:false},'off'));
  assert.throws(()=>applyCommand(state,{...command,rows:[{...repeat,year:2023}]},'other'));
  assert.throws(()=>applyCommand(state,{...command,rows:[repeat,repeat]},'twice'));
  const next=applyCommand(state,command,'once');
  assert.deepEqual(next.records,state.records);
  assert.deepEqual(next.works,state.works);
  assert.equal(next.events[1].workId,id);
  assert.equal(next.events[1].rating,2);
  assert.equal(next.events[1].visibility,'private');
  assert.doesNotMatch(JSON.stringify(publishState(next)),/Invisible/);
  assert.throws(()=>applyCommand(next,command,'again'));
  next.records[0].deletedAt=new Date().toISOString();
  assert.throws(()=>applyCommand(next,{...command,rows:[{...repeat,date:'2025-02-01'}]},'deleted'));
});

import {dateMatches,dueSoon,readCalendar} from '../lib/library/regional.ts';
test('Regional dates filter by region and confirmed identity, including year boundaries',()=>{
  const work={...sample,type:'movies',year:2027};
  const state=applyCommand(emptyState(),{op:'save',work,patch:{}},'calendar');
  const row={title:work.title,type:'movies',year:2027,region:'SA',date:'2027-01-01',confirmed:true};
  const rows=readCalendar(JSON.stringify([row,{...row,region:'GB',date:'2027-02-02'},{...row,confirmed:false,date:'2027-01-10'}]));
  const match=(list=rows)=>dateMatches(state,list,'SA','2026-12-31','');
  assert.equal(match()[0].date,row.date);
  assert.equal(match([...rows,{...rows[0],date:'2027-01-04'}]).length,0);
  assert.throws(()=>readCalendar(JSON.stringify([{...row,date:'2027-02-30'}])));
  assert.equal(dateMatches(state,rows,'SA','2026-12-31','books').length,0);
  state.records[0].releaseDate=row.date;
  assert.equal(match().length,0);
  assert.equal(dueSoon(state,'2026-12-31').length,1);
  assert.equal(dueSoon(state,'2026-12-30').length,0);
  assert.equal(dueSoon(state,'2027-01-02').length,0);
});

test('Octo rejects changed instances, duplicated report rows and late replies after disconnect',async()=>{
  const controller=new AbortController();
  const {signal}=controller;
  const sample=await refreshListening('demo-listener',7,demoListener,signal);
  const check=(data:unknown)=>refreshListening('demo-listener',7,async()=>data,signal);
  await assert.rejects(check({...sample,instance:'unrelated'}));
  const [song]=sample.rollup.topSongs;
  await assert.rejects(check({...sample,rollup:{...sample.rollup,topSongs:[song,song]}}));
  await assert.rejects(refreshListening('demo-listener',7,async()=>{controller.abort();return sample;},signal));
});
