import {openEditor} from '../fixtures/editor.mjs';
import {test,expect} from '@playwright/test';
import {suggestions} from '../fixtures/works.ts';
import {emptyState} from '../../lib/library/model.ts';

const headers={Origin:'http://localhost:3211'};
const read=async api=>(await api.get('/api/library')).json();
const button=(target,name)=>target.getByRole('button',{name,exact:true});
const snapshot=(page,name)=>page.screenshot({path:'work/review/'+name+'.png',style:'nextjs-portal{display:none!important}'});
async function write(api,command) {
  const {revision}=await read(api);
  const result=await api.post('/api/library',{headers,data:{command,revision,requestId:crypto.randomUUID()}});
  expect(result.status(),await result.text()).toBe(200);
}
async function commit(page,target) {
  const posted=page.waitForResponse(r=>r.url().endsWith('/api/library') && r.request().method()==='POST');
  await target.click();
  expect((await posted).status()).toBe(200);
  await expect(page.getByText('Saving…',{exact:true})).toHaveCount(0);
}
test.beforeEach(async({page})=>{
  const result=await page.request.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}});
  expect(result.ok()).toBe(true);
});


const visit='/admin/library?view=';
const widths=[320,360,390,430,768,1024,1280,1440,1920];
const stamp='2026-01-02T01:00:00.000Z';
const work=(n,type='movies')=>({...suggestions[0],title:['Low Tide','Field Notes','South Station','Moon Bridge','Winter Sun','Red Horizon'][n],type,poster:'',provider:'manual',providerId:'',aliases:[],id:'manual:field'+n,year:2023+n%3});
const seed=()=>{
  const state=emptyState();
  for(let n=0;n<6;n++){
    const w=work(n);
    state.works.push(w);
    state.records.push({workId:w.id,addedAt:stamp,updatedAt:stamp,deletedAt:null,episodes:0,season:1,platform:'',hours:null,rating:n===0?4.5:null,favorite:null,notes:'',visibility:'private',status:n<3?'completed':'backlog'});
    if(n<3) state.events.push({id:'e'+n,workId:w.id,date:n===2?null:'2026-01-02',rating:n?3:4.5,kind:'watch',review:n?'':'The sound of the harbor stayed with me.',spoiler:false,season:1,episodeFrom:null,episodeTo:null,createdAt:stamp,updatedAt:stamp,deletedAt:null,visibility:'private'});
  }
  return state;
};
const scenario=(name,run)=>test(name,async({page,request})=>{
  const api=page.request,original=await read(api),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await write(api,{op:'restore',state:seed()});
    await run(page,api,request);
    expect(errors).toEqual([]);
  } finally {await write(api,{op:'restore',state:original.state});}
});
async function sizes(page,name,selector='body'){
  for(const width of widths){
    await page.setViewportSize({width,height:width<761?850:960});
    await page.waitForFunction(m=>!!document.querySelector('.phone-dock')===m,width<=760);
    await expect.poll(()=>page.locator(selector).first().evaluate(el=>el.scrollWidth<=el.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth),{message:name+' '+width}).toBe(true);
    if(name==='harbor') await page.getByRole('link',{name:'Open in Harbor'}).evaluate(el=>el.scrollIntoView({block:'center'}));
    if(selector==='dialog') await page.locator('dialog .recommendation').first().evaluate(el=>el.scrollIntoView({block:'center'}));
    if(width===390||width===1280)await snapshot(page,name+'-'+width);
  }
}
scenario('Diary dates, device preferences and responsive collection',async page=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(visit+'diary');
  await expect(page.locator('.journal-day')).toHaveCount(2);
  await sizes(page,'diary');
  await page.getByText('Calendar',{exact:true}).click();
  await button(page,'2026-01-02 · 2 entries').click();
  await expect(page.locator('.diary-entry')).toHaveCount(2);
  await page.goBack();
  await expect(page.locator('.diary-entry')).toHaveCount(3);
  await page.goto(visit+'collection&status=all');
  await sizes(page,'shelf');
  await button(page,'Filters').click();
  await page.getByRole('combobox',{name:'Cover size'}).click();
  await page.getByRole('option',{name:'Compact'}).click();
  await page.keyboard.press('Escape');
  await page.goto(visit+'settings');
  await page.getByText('Display on this device').click();
  await page.getByLabel('Start page').selectOption('diary');
  await page.getByLabel('Hide ratings').check();
  await page.goto('/admin/library');
  await expect(page.locator('.journal-day')).toHaveCount(2);
  await expect(page.locator('.az-library')).toHaveAttribute('data-density','compact');
  await expect(page.locator('.diary-entry .poster-rating:visible')).toHaveCount(0);
});

scenario('Optional connections stay off until enabled and disconnect clears sample',async(page,api,guest)=>{
  await write(api,{op:'workspace',visibleTypes:['movies','music'],sections:['continue']});
  await page.goto(visit+'settings');
  await page.getByText('Optional integrations',{exact:true}).click();
  await page.getByLabel('Open movies, TV shows and anime in').selectOption('stremio');
  await page.getByLabel('Enable sample listening reports').check();
  await page.getByText('Open Music',{exact:true}).click();
  await page.getByText('Listening · private sample').click();
  await button(page,'Refresh report').click();
  await expect(page.getByText('30 plays · 2 hours')).toBeVisible();
  await page.getByText('Listening · private sample').scrollIntoViewIfNeeded();
  await sizes(page,'listening');
  await button(page,'Review track').first().click();
  await commit(page,button(page.getByRole('dialog'),'Save entry'));
  await page.getByText('Listening · private sample').click({trial:true});
  if(!(await button(page,'Disconnect and clear sample').isVisible()))await page.getByText('Listening · private sample').click();
  await page.getByLabel('Simulated listener response').selectOption('switched');
  await button(page,'Refresh report').click();
  await expect(page.getByText('Unable to verify this listener. Reconnect and retry.')).toBeVisible();
  await expect(page.getByText('30 plays · 2 hours')).toHaveCount(0);
  await page.getByLabel('Simulated listener response').selectOption('limited');
  await button(page,'Refresh report').click();
  await expect(page.getByText(/Rate limited. Automatic refresh paused/)).toBeVisible();
  await button(page,'Disconnect and clear sample').click();
  await expect(page.getByText('Listening · private sample')).toHaveCount(0);
  expect((await read(api)).state.records).toHaveLength(7);
  expect((await read(api)).state.events).toHaveLength(3);
  expect(JSON.stringify(await read(guest))).not.toContain('Night Crossing');
});

scenario('Octo file review stays private and saves one selected track without creating plays',async(page,api,guest)=>{
  await write(api,{op:'workspace',visibleTypes:['movies','music'],sections:['continue']});
  const before=await read(api);
  await page.goto(visit+'collection&type=music&status=all');
  const summary=page.getByText('Octo · private report',{exact:true});
  await expect(summary).toHaveCount(0);
  await page.goto(visit+'settings');
  await page.getByText('Optional integrations',{exact:true}).click();
  await page.getByLabel('Preview local Octo reports').check();
  await page.getByText('Open Music',{exact:true}).click();
  await summary.click();
  const file=page.getByLabel('Octo summary JSON',{exact:false});
  await expect(file).toBeDisabled();
  await page.getByLabel('Instance alias').fill('studio');
  await page.getByLabel('Listener alias').fill('river');
  const upload=()=>file.setInputFiles('public/library/octo-example.json');
  await upload();
  const plays=page.getByText('12 plays · 1 hour');
  await expect(plays).toBeVisible();
  await page.getByLabel('Listener alias').fill('other');
  await expect(plays).toHaveCount(0);
  await upload();
  await expect(page.getByText(/Check the listener, instance/)).toBeVisible();
  await page.getByLabel('Listener alias').fill('river');
  await upload();
  await expect(plays).toBeVisible();
  expect((await read(api)).revision).toBe(before.revision);
  await button(page,'Review track Quiet Bridge').click();
  await commit(page,button(page.getByRole('dialog'),'Save entry'));
  const after=await read(api);
  expect(after.state.events).toEqual(before.state.events);
  expect(after.state.records).toHaveLength(before.state.records.length+1);
  expect(after.state.records.find(r=>r.workId.startsWith('manual:report:'))).toMatchObject({status:'backlog',visibility:'private'});
  expect(JSON.stringify(after.state)).not.toMatch(/studio|river|songId|Tin Clouds/);
  expect(JSON.stringify(await read(guest))).not.toContain('Quiet Bridge');
  if(!(await plays.isVisible())){await summary.click();await page.getByLabel('Instance alias').fill('studio');await page.getByLabel('Listener alias').fill('river');await upload();}
  await expect(button(page,'View saved track')).toBeVisible();
  await button(page,'Turn off local reports').click();
  await expect(summary).toHaveCount(0);
});

scenario('Mobile share is redirect-only and rejects conflicts',async(page,api)=>{
  const before=await read(api),url='https://myanimelist.net/anime/42';
  const send=form=>api.post('/admin/share',{form,maxRedirects:0});
  expect((await send({url,text:'other'})).status()).toBe(400);
  expect((await send({url:'https://example.invalid/'})).status()).toBe(400);
  const reply=await send({text:url});
  expect(reply.status()).toBe(303);
  await page.goto(reply.headers().location);
  await expect(page.getByRole('dialog').getByLabel('Title',{exact:true})).toBeVisible();
  expect((await read(api)).revision).toBe(before.revision);
});

scenario('Identity, goals, ranking and caption sharing are explicit',async(page,api,guest)=>{
  await page.goto(visit+'settings');
  await page.getByText('Defining favorites and personal goals').click();
  await button(page,'+ Low Tide').click();
  await button(page,'+ South Station').click();
  await button(page,'+ Red Horizon').click();
  await page.getByLabel('Movies entries').fill('12');
  await commit(page,button(page,'Save private choices'));
  await page.goto(visit+'overview');
  await expect(page.getByRole('heading',{name:'Defining favorites'})).toBeVisible();
  await sizes(page,'favorites');
  await page.goto(visit+'lists');
  await button(page,'Create list').click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('List name').fill('Out at sea');
  await dialog.getByLabel('Number this ranking').check();
  await button(dialog,'Low Tide').click();
  await dialog.getByLabel('Caption for Low Tide').fill('One long summer');
  await commit(page,button(dialog,'Save list'));
  expect(JSON.stringify(await read(guest))).not.toContain('One long summer');
  const {state}=await read(api);
  expect(state.lists[0].ranked).toBe(true);
  expect(state.lists[0].captions[0].text).toBe('One long summer');
  await write(api,{op:'edit',workId:'manual:field0',patch:{visibility:'public',liked:true,duration:120}});
  await write(api,{op:'profile-publish',profile:{name:'River',bio:'At sea'}});
  await write(api,{op:'share-picks',defining:['manual:field0']});
  const shared=(await read(guest)).state;
  expect(shared.publishedProfile.defining).toEqual(['manual:field0']);
  expect(shared.records[0].liked).toBeUndefined();
  expect(shared.preferences).toBeUndefined();
  for(const visibility of ['private','public'])await write(api,{op:'edit',workId:'manual:field0',patch:{visibility}});
  expect((await read(guest)).state.publishedProfile.defining).toBeUndefined();
});

scenario('Discovery explains time, mood and tag filtering and dismissal',async(page,api)=>{
  await write(api,{op:'edit',workId:'manual:field4',patch:{tags:['Cozy'],duration:24}});
  await page.goto(visit+'overview');
  await button(page,'Pick for me').click();
  const dialog=page.getByRole('dialog');
  await dialog.getByText('Match my mood and time').click();
  await dialog.getByLabel('In the mood for').selectOption('Relaxing');
  await dialog.getByLabel('Time available').selectOption('30');
  await expect(dialog.locator('.recommendation')).toHaveCount(1);
  await expect(dialog.getByText(/24 min estimate/)).toBeVisible();
  await sizes(page,'discovery','dialog');
  await button(dialog,'Skip').click();
  await expect(dialog.getByText(/No matching titles/)).toBeVisible();
});

scenario('Memories isolate private events, export and revoke public counts',async(page,api,anon)=>{
  const data=seed();
  data.events[0].visibility='public';
  await write(api,{op:'restore',state:data});
  await write(api,{op:'profile-publish',profile:{name:'Elin',bio:'A reader'}});
  await page.goto(visit+'diary');
  await page.getByText('Monthly and annual memories').click();
  await page.getByLabel('Recap period').selectOption('2026');
  await expect(page.getByText('2 titles in 2026')).toBeVisible();
  await sizes(page,'memories');
  await page.getByText('Preview public recap').click();
  await expect(page.locator('.memory-card')).toContainText('1 published diary entry');
  const download=page.waitForEvent('download');
  await button(page,'Download SVG').click();
  expect((await download).suggestedFilename()).toBe('TasteLog-2026.svg');
  await commit(page,button(page,'Publish this recap'));
  expect((await read(anon)).state.publishedProfile.recap.entries).toBe(1);
  await page.goto('/library?preview=visitor');
  await expect(page.locator('.memory-card')).toContainText('1 title');
  await write(api,{op:'event-delete',id:'e0',restore:false});
  expect((await read(anon)).state.publishedProfile.recap).toBeUndefined();
});

scenario('Community preview is isolated, reversible and ephemeral',async(page,api,guest)=>{
  const before=await read(api);
  await page.goto(visit+'settings');
  await page.getByText('Community lab · off by default').click();
  const requests=[];
  page.on('request',r=>{if(r.method()==='POST'||!r.url().startsWith('http://localhost:3211/'))requests.push(r.url());});
  await button(page,'Try community preview').click();
  await button(page,'Follow Nia').click();
  await button(page,'Like review').click();
  await button(page,'Suggest for group list').click();
  await page.getByLabel('Recommendation draft for Nia').fill('A draft only');
  await page.getByText('Community lab · off by default').scrollIntoViewIfNeeded();
  await sizes(page,'community');
  await button(page,'Block Nia').click();
  await expect(button(page,'Like review')).toHaveCount(0);
  await expect(page.getByText(/Group list preview/)).toHaveCount(0);
  await button(page,'Unblock Nia').click();
  await expect(button(page,'Follow Nia')).toHaveAttribute('aria-pressed','false');
  await button(page,'Follow Nia').click();
  await expect(page.getByLabel('Recommendation draft for Nia')).toHaveValue('');
  await button(page,'Reset and exit preview').click();
  expect(requests).toEqual([]);
  expect((await read(api)).revision).toBe(before.revision);
  expect(JSON.stringify(await read(guest))).not.toContain('Nia');
});

scenario('Choose one app for every screen category and review Harbor writes separately',async(page,api)=>{
  const data=seed();
  data.works[0].sourceUrl='https://www.imdb.com/title/tt1234567/';
  await write(api,{op:'restore',state:data});
  const before=await read(api);
  const details=async()=>{
    await page.goto(visit+'collection&status=all');
    await openEditor(page,page.locator('[data-work-id="manual:field0"]').first());
    await expect(page.locator('.detail-hero')).toBeVisible();
  };
  await details();
  await expect(page.getByRole('link',{name:/^Open in (Harbor|Stremio)/})).toHaveCount(0);
  await page.goto(visit+'settings');
  await page.getByText('Optional integrations',{exact:true}).click();
  await page.getByLabel('Open movies, TV shows and anime in').selectOption('stremio');
  await details();
  await expect(page.getByRole('link',{name:'Open in Stremio'})).toHaveAttribute('href','stremio:///detail/movie/tt1234567');
  await expect(page.getByText('Review Harbor add')).toHaveCount(0);
  await expect(page.getByText('Preview watchlist action')).toHaveCount(0);
  await page.goto(visit+'settings');
  await page.getByText('Optional integrations',{exact:true}).click();
  await page.getByText('Choose by category',{exact:true}).click();
  await expect(page.getByLabel('TV shows application')).toHaveValue('stremio');
  await page.getByLabel('Movies application').selectOption('community');
  await page.getByText('Harbor watchlist',{exact:true}).click();
  await page.getByLabel('Enable Harbor companion requests').check();
  await details();
  await sizes(page,'harbor','dialog:has(.detail-hero)');
  await expect(button(page,'Simulate add')).toHaveCount(0);
  await expect(page.getByRole('link',{name:'Open in Harbor'})).toHaveAttribute('href','harbor://detail/movie/tt1234567');
  await page.getByText('Review Harbor add',{exact:true}).click();
  const expected=new URLSearchParams({type:'movie',id:'tt1234567',name:data.works[0].title});
  await expect(page.getByRole('link',{name:'Continue to Harbor'})).toHaveAttribute('href','tastelog-harbor://watchlist/v1?'+expected);
  await page.goto(visit+'settings');
  await page.getByText('Optional integrations',{exact:true}).click();
  await page.getByLabel('Open movies, TV shows and anime in').selectOption('manual');
  await details();
  await expect(page.getByRole('link',{name:/^Open in (Harbor|Stremio)/})).toHaveCount(0);
  expect((await read(api)).revision).toBe(before.revision);
});

scenario('Public indexed detail and search exclude private aliases after catalog repair',async(page,api,anon)=>{
  const source={...work(1),id:'manual:hidden',title:'Sealed draft',aliases:['Hidden alternate']};
  const target={...work(2),id:'tmdb:movie:751',provider:'tmdb',providerId:'751',title:'Sky Street'};
  for(const w of [source,target])await write(api,{op:'save',work:w,patch:{notes:'Confidential notes'}});
  const list={id:'list:film',name:'Quiet films',description:'',visibility:'public',workIds:[target.id],ranked:true,captions:[{workId:target.id,text:'A silent morning'}]};
  await write(api,{op:'list',list});
  await write(api,{op:'reconcile',sourceId:source.id,work:target,recordFrom:'target'});
  for(const query of ['work='+target.id,'browse=1&list=list:film&status=all']){
    const response=await anon.get('/api/library?'+query);
    expect(response.status()).toBe(200);
    const body=await response.text();
    expect(body).toContain('Sky Street');
    expect(body).not.toMatch(/Sealed draft|Hidden alternate|Confidential notes/);
  }
  const matches=await anon.get('/api/library?browse=1&status=all&list=list:film&q=Hidden');
  expect(matches.status()).toBe(200);
  expect((await matches.json()).works).toEqual([]);
  await page.goto('/library?preview=visitor&view=collection&list=list:film&viewMode=list');
  await expect(page.getByText(/A silent morning/)).toBeVisible();
  await write(api,{op:'list',list:{...list,workIds:[],captions:[]}});
  expect((await anon.get('/api/library?work='+target.id)).status()).toBe(404);
  expect(JSON.stringify(await read(anon))).not.toContain('A silent morning');
});
