import {openEditor} from '../fixtures/editor.mjs';
import { test, expect } from '@playwright/test';
import { suggestions } from '../fixtures/works.ts';
import { emptyState, exportBackup, backupSchema } from '../../lib/library/model.ts';
import { restoredLibrary } from '../../lib/library/backup.ts';

const headers = { Origin:'http://localhost:3211' };
const read = async api => (await api.get('/api/library')).json();
const button = (parent,name) => parent.getByRole('button',{name,exact:true});
const music = (id,title,metadata) => ({...suggestions[0],title,type:'music',id:'manual:'+id,poster:'',provider:'manual',providerId:'',music:metadata});
async function send(api,command,requestId=crypto.randomUUID(),revision) {
  return api.post('/api/library',{headers,data:{command,requestId,revision:revision ?? (await read(api)).revision}});
}
async function write(api,command) {
  const response=await send(api,command);
  expect(response.ok(),await response.text()).toBeTruthy();
}
async function choose(page,label,option) {
  await page.getByRole('combobox',{name:label,exact:true}).click();
  await page.getByRole('option',{name:option,exact:true}).click();
}
async function commit(page,label) {
  const posted=page.waitForResponse(r=>r.url().endsWith('/api/library') && r.request().method()==='POST');
  await button(page.getByRole('dialog'),label).click();
  expect((await posted).ok()).toBeTruthy();
  await expect(page.getByText('Saving…',{exact:true})).toHaveCount(0);
}
let original;
test.beforeEach(async({page})=>{
  const api=page.request;
  await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}});
  original=(await read(api)).state;
  await write(api,{op:'restore',state:emptyState()});
});
test.afterEach(async({page})=>{await write(page.request,{op:'restore',state:original});});
const collection='/admin/library?view=collection&type=music&status=all';
const album=music('harbor','Salt Lines',{kind:'album',credits:['Mira North'],tracks:['Dusk','Dawn']});
test('Two albums sharing a title keep their respective artists and releases',async({page,request})=>{
  await page.setViewportSize({width:390,height:844});
  const dialog=page.getByRole('dialog');
  for(const [artist,edition] of [['Mira North','First pressing'],['Noël West','Deluxe']]) {
    await page.goto(collection);
    await button(page.getByRole('navigation',{name:'Library'}),'Add title').click();
    await expect(dialog.getByRole('combobox',{name:'Category'})).toContainText('Music');
    if(await button(dialog,'Add manually').count()) await button(dialog,'Add manually').click();
    await dialog.getByLabel('Title',{exact:true}).fill('Salt Lines');
    await dialog.getByLabel('Artist credits',{exact:false}).fill(artist);
    await dialog.getByLabel('Edition',{exact:true}).fill(edition);
    await dialog.getByLabel('Track list',{exact:false}).fill('Dusk\nDawn');
    if(artist==='Mira North') await dialog.getByLabel('Release year (optional)').fill('2024');
    await button(dialog,'Continue').click();
    await dialog.getByLabel('Vinyl',{exact:true}).check();
    await commit(page,'Save entry');
    await expect(dialog).toHaveCount(0);
  }
  const api=page.request;
  const state=(await read(api)).state;
  expect(state.works.map(w=>w.year)).toEqual([2024,null]);
  expect(state.works[1].music).toMatchObject({credits:['Noël West'],edition:'Deluxe',tracks:['Dusk','Dawn']});
  expect(state.records.every(r=>r.visibility==='private' && r.ownedFormats[0]==='Vinyl')).toBe(true);
  await write(api,{op:'edit',workId:state.works[0].id,patch:{visibility:'public'}});
  expect(JSON.stringify((await read(request)).state)).not.toMatch(/Vinyl|Noël|ownedFormats/);
  await page.goto(collection);
  const tiles=page.locator('.collection-grid .poster-frame');
  await expect(tiles).toHaveCount(2);
  await expect(tiles.first()).toBeVisible();
  const size=await tiles.first().boundingBox();
  expect(Math.abs(size.height-size.width)).toBeLessThan(1);
  await expect(tiles.first().locator('.missing-cover')).toBeVisible();
  await page.screenshot({path:'work/review/music-phone.png',style:'nextjs-portal{display:none!important}'});
  await page.goto(collection+'&q=noel');
  await expect(tiles).toHaveCount(1);
  await openEditor(page,tiles.first());
  await expect(dialog.getByText('Dawn',{exact:true})).toBeVisible();
  await expect(dialog.getByText(/Deluxe/).first()).toBeVisible();
});

test('Favoriting one track does not add every track as a record',async({page,request})=>{
  const api=page.request;
  await write(api,{op:'save',work:album,patch:{}});
  await page.goto(collection);
  await openEditor(page,button(page,'Salt Lines'));
  const dialog=page.getByRole('dialog');
  await button(dialog,'Save track Dusk').click();
  await dialog.getByLabel('Track artists').fill('Mira North\nNoël West');
  await commit(page,'Favorite track');
  const state=(await read(api)).state;
  expect(state.records).toHaveLength(2);
  const track=state.works[1];
  expect(track.music).toMatchObject({kind:'track',credits:['Mira North','Noël West']});
  expect(state.records[1]).toMatchObject({albumId:album.id,favorite:1,visibility:'private'});
  await write(api,{op:'edit',workId:track.id,patch:{visibility:'public'}});
  const guest=(await read(request)).state;
  expect(guest.works.map(w=>w.id)).toEqual([track.id]);
  expect(JSON.stringify(guest)).not.toContain(album.id);
  await write(api,{op:'remove',workId:album.id,restore:false});
  await page.goto(collection+'&musicKind=track');
  await expect(page.locator('.poster-title')).toHaveText(['Dusk']);
  await openEditor(page,button(page,'Dusk'));
  await expect(dialog.getByText('Salt Lines',{exact:true})).toHaveCount(0);
  await button(dialog,'Close').click();
  await button(page,'Add title').click();
  await choose(page,'Category','Music');
  await button(dialog,'Add manually').click();
  await choose(page,'Music type','Artist');
  await dialog.getByLabel('Title',{exact:true}).fill('Noël West');
  await button(dialog,'Continue').click();
  await commit(page,'Save entry');
  await expect(dialog).toHaveCount(0);
  await page.goto(collection);
  await button(page,'Filters').click();
  await choose(page,'Music type','Artists');
  await button(dialog,'Show results').click();
  await expect(page.locator('.poster-title')).toHaveText(['Noël West']);
  await openEditor(page,button(page,'Noël West'));
  await expect(button(dialog,'Log a listen')).toHaveCount(0);
  expect((await read(api)).state.records[2].favorite).toBe(2);
});

test('Repeated plays are preserved without double counting a retried request',async({page,request})=>{
  const api=page.request, dialog=page.getByRole('dialog');
  const track=music('song','Dusk',{kind:'track',credits:['Mira North']});
  await write(api,{op:'save',work:album,patch:{rating:4,visibility:'public'}});
  await page.goto(collection);
  await openEditor(page,button(page,'Salt Lines'));
  await button(dialog,'Log a listen').click();
  await dialog.locator('input[type=date]').fill('2025-12-31');
  await commit(page,'Save entry');
  await expect(dialog).toHaveCount(0);
  const log=(work,id,date)=>({op:'log',work,collectionEffect:'update',updateRating:false,
    event:{id,workId:work.id,kind:'listen',date,visibility:'private',review:'',rating:2,spoiler:false,
      episodeFrom:null,episodeTo:null,season:1}});
  const replay=log(album,'repeat','2025-12-31');
  expect((await send(api,replay,'intentional')).ok()).toBeTruthy();
  expect((await send(api,replay,'intentional')).ok()).toBeTruthy();
  await write(api,log(track,'song','2025-12-31'));
  await write(api,log(track,'jan','2026-01-01'));
  await write(api,log(track,'unknown',null));
  const state=(await read(api)).state;
  expect(state.records[0].rating).toBe(4);
  expect(state.events).toHaveLength(5);
  expect((await read(request)).state.events).toHaveLength(0);
  await write(api,{op:'restore',state:restoredLibrary(backupSchema.parse(exportBackup(state)).state,false)});
  expect((await read(request)).state.works).toHaveLength(0);
  await page.goto(collection);
  await page.getByText('Listening by month',{exact:true}).click();
  await page.getByLabel('Listening month').fill('2025-12');
  await expect(page.getByText('2 album plays · 1 track play · 2 distinct titles')).toBeVisible();
  await page.getByLabel('Listening month').fill('2026-01');
  await expect(page.getByText('0 album plays · 1 track play · 1 distinct title',{exact:true})).toBeVisible();
  await page.goto('/admin/library?view=diary&type=music');
  await expect(page.locator('.diary-entry')).toHaveCount(5);
});

test('An artist or release identifier is never interpreted as a Steam AppID',async({page,request})=>{
  const api=page.request;
  for(const entity of ['artist','release','recording','release-group']) {
    expect((await api.get('/api/library/catalog?type=music&steamAppId=123&entity='+entity)).status()).toBe(400);
  }
  expect((await request.get('/api/library/music?entity=artist&q=Mira')).ok()).toBeFalsy();
  if(process.env.LIBRARY_MUSIC_FIXTURES!=='1') {
    expect((await api.get('/api/library/music?entity=release&q=Tide')).status()).toBe(503);
    return;
  }
  await page.setViewportSize({width:390,height:844});
  await page.goto(collection);
  await button(page.getByRole('navigation',{name:'Library'}),'Add title').click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('Title',{exact:true}).fill('My own title');
  await dialog.getByText('Look up on MusicBrainz').click();
  await dialog.getByLabel('MusicBrainz search').fill('Salt Lines');
  await button(dialog,'Search MusicBrainz').click();
  await expect(dialog.locator('.music-match')).toHaveCount(2);
  await dialog.locator('.music-match').first().click();
  await button(dialog,'Confirm metadata').click();
  await expect(dialog.getByLabel('Title',{exact:true})).toHaveValue('My own title');
  await expect(dialog.getByLabel('Artist credits',{exact:false})).toHaveValue('Mira North');
  await dialog.getByLabel('MusicBrainz search').fill('Unavailable');
  await button(dialog,'Search MusicBrainz').click();
  await expect(dialog.getByText(/wait|try again/i)).toBeVisible();
  await button(dialog,'Continue').click();
  await commit(page,'Save entry');
  const work=(await read(api)).state.works[0];
  expect(work.music.musicBrainz).toEqual({entity:'release',id:'11111111-1111-4111-8111-111111111111',group:'22222222-2222-4222-8222-222222222222'});
  expect(work.providerId).toBe('');
  expect(work.poster).toBe('');
});

test('A partial import cannot overwhelm the document or revive removed tracks',async({page,request})=>{
  const api=page.request;
  const song=music('song','Tide',{kind:'track',credits:['Ada North']});
  const removed=music('gone','Gone',{kind:'track',credits:['Ada North']});
  for(const w of [song,removed,album,{...album,id:'manual:other'}]) await write(api,{op:'save',work:w,patch:{rating:4}});
  await write(api,{op:'remove',workId:removed.id,restore:false});
  const play={id:'p1',date:'2025-12-31',title:'Tide',artist:'Ada North',kind:'track',playedAt:'2026-01-01T01:00:00Z'};
  const history={source:'private-player',complete:true,plays:[play,play,{...play,id:'p2',title:'Gone'},
    {...play,id:'p3',kind:'album',title:'Salt Lines',artist:'Mira North'},{...play,id:'p4',date:'2026-01-01'}]};
  const file=data=>page.getByLabel('Listening JSON').setInputFiles({name:'listens.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await page.goto('/admin/library?view=settings');
  await page.getByText('Import listening history',{exact:true}).click();
  await file({...history,complete:false});
  await expect(page.getByText(/complete listening file/i)).toBeVisible();
  await file(history);
  await page.getByLabel('First day').fill('2025-12-01');
  await page.getByLabel('Last day').fill('2025-12-31');
  await button(page,'Review listens').click();
  await expect(page.getByText('1 new · 1 existing · 2 skipped · 1 needs review')).toBeVisible();
  const confirm=button(page,'Import private listens');
  await expect(confirm).toBeDisabled();
  await page.getByLabel('Confirm private import').check();
  const before=await read(api);
  const posted=page.waitForResponse(r=>r.url().endsWith('/api/library') && r.request().method()==='POST');
  await confirm.click();
  expect((await posted).ok()).toBeTruthy();
  const command={op:'import-listens',source:history.source,window:{from:'2025-12-01',to:'2025-12-31'},
    entries:[{play,workId:song.id,eventId:crypto.randomUUID()}]};
  await expect(page.getByText('Listening history imported privately.')).toBeVisible();
  expect((await send(api,command,crypto.randomUUID(),before.revision)).status()).toBe(409);
  await write(api,command);
  const state=(await read(api)).state;
  expect(state.events).toHaveLength(1);
  expect(state.events[0]).toMatchObject({workId:song.id,date:'2025-12-31',kind:'listen',visibility:'private'});
  expect(state.records).toEqual(before.state.records);
  expect((await read(request)).state.events).toHaveLength(0);
});

test('Same-name tracks show the private album in owner controls only',async({page,request})=>{
  const api=page.request, dialog=page.getByRole('dialog');
  for(const parent of [album,{...album,id:'manual:reissue',title:'Blue Maps'}]) {
    await write(api,{op:'save',work:parent,patch:{}});
    const w=music('track-'+parent.id,'Dusk',{kind:'track',credits:['Mira North']});
    await write(api,{op:'save',work:w,patch:{albumId:parent.id,visibility:'public'}});
  }
  await page.goto(collection+'&musicKind=track');
  await expect(page.locator('.poster-meta').filter({hasText:'Blue Maps'})).toHaveCount(1,{timeout:2500});
  await openEditor(page,page.locator('.poster-meta').filter({hasText:'Blue Maps'}).locator('..').getByRole('button',{name:'Dusk'}).first());
  await expect(dialog.getByText(/Blue Maps/).first()).toBeVisible();
  await button(dialog,'Log a listen').click();
  await expect(dialog.getByText(/Blue Maps/)).toBeVisible();
  await commit(page,'Save entry');
  await page.goto('/admin/library?view=diary&type=music');
  const entry=page.locator('.diary-entry').first();
  await expect(entry).toContainText('Blue Maps');
  await button(entry,'Edit').click();
  await expect(dialog.getByText(/Blue Maps/)).toBeVisible();
  await page.goto('/admin/library?view=lists');
  await button(page,'Create list').click();
  const choice=dialog.locator('.result').filter({hasText:'Blue Maps'}).filter({hasText:'Dusk'});
  await choice.click();
  await expect(dialog.locator('.ordered-row')).toContainText('Blue Maps');
  expect(JSON.stringify((await read(request)).state)).not.toMatch(/Blue Maps|Salt Lines|albumId/);
});

test('Switching from a listen to an artist saves only a favorite',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await write(page.request,{op:'save',work:album,patch:{}});
  await page.goto(collection);
  const dialog=page.getByRole('dialog');
  await openEditor(page,button(page,'Salt Lines'));
  await button(dialog,'Log a listen').click();
  await button(dialog,'Choose another title').click();
  await button(dialog,'Add manually').click();
  await choose(page,'Music type','Artist');
  await dialog.getByLabel('Title',{exact:true}).fill('Mira North');
  await button(dialog,'Continue').click();
  await expect(dialog.locator('input[type=date]')).toHaveCount(0,{timeout:2000});
  await commit(page,'Save entry');
  const state=(await read(page.request)).state;
  expect(state.records[1].favorite).toBe(1);
  expect(state.events).toHaveLength(0);
});

test('A second history batch reuses the local file and needs fresh confirmation',async({page})=>{
  await write(page.request,{op:'save',work:album,patch:{}});
  await page.goto('/admin/library?view=settings');
  await page.getByText('Import listening history',{exact:true}).click();
  const plays=Array.from({length:26},(_,i)=>({id:String(i),date:'2025-07-01',kind:'album',title:'Salt Lines',artist:'Mira North'}));
  await page.getByLabel('Listening JSON').setInputFiles({name:'batch.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({source:'player',complete:true,plays}))});
  await button(page,'Review listens').click();
  for(const count of [25,1]){
    await expect(page.getByText(new RegExp('^'+count+' selected'))).toBeVisible({timeout:2500});
    const confirm=button(page,'Import private listens');
    await expect(confirm).toBeDisabled();
    await page.getByLabel('Confirm private import').check();
    const posted=page.waitForResponse(r=>r.url().endsWith('/api/library') && r.request().method()==='POST');
    await confirm.click();
    expect((await posted).ok()).toBeTruthy();
  }
  expect((await read(page.request)).state.events).toHaveLength(26);
});
