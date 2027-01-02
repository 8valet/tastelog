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

const link='/admin/library?quickAdd=tmdb&category=tv&externalId=990&title=Winter+Orchard&year=2021&season=2&episode=4';
test('An incoming episode is an owner-only preview with explicit category consent, retry and Undo',async({page,request})=>{
  const api=page.request,original=await read(api);
  const dialog=page.getByRole('dialog');
  try {
    await write(api,{op:'restore',state:{...emptyState(),preferences:{visibleTypes:['movies']}}});
    const start=await read(api);
    await page.setViewportSize({width:390,height:844});
    await page.goto(link);
    await expect(button(dialog,'Enable TV shows')).toBeVisible();
    expect((await read(api)).revision).toBe(start.revision);
    await commit(page,button(dialog,'Enable TV shows'));
    await expect(dialog.getByLabel('Title',{exact:true})).toHaveValue('Winter Orchard');
    await button(dialog,'Continue').click();
    await expect(dialog.getByLabel('From episode')).toHaveValue('4');
    await dialog.getByLabel('Through episode').fill('6');
    await dialog.getByLabel('Favorite',{exact:true}).check();
    await expect(button(dialog,'Save entry')).toBeInViewport();
    await snapshot(page,'quick-episodes-phone');
    await dialog.getByText('Add a review (optional)').click();
    await dialog.getByLabel('Review',{exact:true}).fill('Private first draft');
    await dialog.getByLabel('Contains spoilers').check();
    await dialog.getByLabel('Date · today by default').fill('2024-01-08');
    const ids=[];
    await page.route('**/api/library',async route=>{
      if (route.request().method()!=='POST') return route.continue();
      ids.push(route.request().postDataJSON().requestId);
      if (ids.length===1) return route.abort();
      return route.continue();
    });
    await button(dialog,'Save entry').click();
    await expect(dialog.getByText(/not been confirmed/)).toBeVisible();
    await commit(page,button(dialog,'Save entry'));
    await expect(dialog).toHaveCount(0);
    expect(ids[1]).toBe(ids[0]);
    const {state}=await read(api);
    expect(state.events).toHaveLength(1);
    expect(state.events[0]).toMatchObject({date:'2024-01-08',spoiler:true,episodeFrom:4,episodeTo:6,season:2,visibility:'private'});
    expect(state.records[0]).toMatchObject({status:'active',episodes:6,favorite:1,visibility:'private'});
    expect((await read(request)).state.works).toEqual([]);
    await page.goto('/admin/library');
    await commit(page,button(page,'Watched S2 E7'));
    await expect(button(page,'Watched S2 E8')).toBeVisible();
    await commit(page,button(page,'Undo'));
    await expect(button(page,'Watched S2 E7')).toBeVisible();
    await page.goto(link);
    await button(dialog,'Winter Orchard · TV shows 2021 990').click();
    await dialog.getByRole('combobox',{name:'What would you like to do?'}).click();
    await page.getByRole('option',{name:'Review a season'}).click();
    await commit(page,button(dialog,'Save entry'));
    expect((await read(api)).state.works).toHaveLength(1);
    expect((await read(api)).state.events.at(-1).kind).toBe('season');
    await page.goto('/library?preview=visitor&quickAdd=tmdb&category=tv&externalId=990');
    await expect(page.getByRole('link',{name:'Exit preview'})).toBeVisible();
    await expect(dialog).toHaveCount(0);
  } finally {await write(api,{op:'restore',state:original.state});}
});

test('Paste a catalog link, restore privately, preserve notes and undo the collection change',async({page})=>{
  const api=page.request,original=await read(api);
  const dialog=page.getByRole('dialog');
  const movie={...suggestions.find(w=>w.type==='movies'),id:'tmdb:movie:123',provider:'tmdb',providerId:'123',title:'Night Ferries',year:2025,poster:''};
  try {
    await write(api,{op:'restore',state:emptyState()});
    await write(api,{op:'save',work:movie,patch:{visibility:'public',notes:'retained',rating:4}});
    await write(api,{op:'remove',workId:movie.id,restore:false});
    await page.goto('/admin/library');
    await page.getByRole('button',{name:/^Add (your first )?title$/}).click();
    await dialog.getByText('Quick Add from a link').click();
    await dialog.getByLabel('Catalog link').fill('https://www.themoviedb.org/movie/123');
    await button(dialog,'Preview title').click();
    await dialog.getByRole('button',{name:/Night Ferries/}).click();
    await commit(page,button(dialog,'Restore privately'));
    await expect(dialog.getByRole('combobox',{name:'Collection visibility'})).toContainText('Private');
    await expect(button(dialog,'Save entry')).toBeInViewport();
    await snapshot(page,'quick-add-desktop');
    await dialog.getByLabel('Favorite',{exact:true}).check();
    await dialog.getByText('Private details').click();
    await dialog.getByLabel('Tags').fill('Ferry, Winter');
    await commit(page,button(dialog,'Save entry'));
    await expect(dialog).toHaveCount(0);
    expect((await read(api)).state.records[0]).toMatchObject({visibility:'private',rating:4,notes:'retained',tags:['Ferry','Winter'],favorite:1});
    await commit(page,button(page,'Undo'));
    expect((await read(api)).state.records[0]).toMatchObject({visibility:'private',rating:4,notes:'retained',favorite:null});
  } finally {await write(api,{op:'restore',state:original.state});}
});

test('Continue supports game sessions, reading progress and repeat plays without completing titles',async({page})=>{
  const api=page.request,original=await read(api);
  const dialog=page.getByRole('dialog');
  try {
    await write(api,{op:'restore',state:emptyState()});
    for (const work of [
      {type:'games',title:'Wind Chase'},
      {type:'books',title:'Snow',book:{authors:['A. Green'],pages:240},format:'Print'},
      {type:'music',title:'With Me',music:{kind:'track',credits:['Ever West']}}
    ]) await write(api,{op:'save',work:{...suggestions[0],...work,poster:'',id:'manual:'+work.type,provider:'manual',providerId:''},patch:{status:'active',...(work.type==='games'&&{hours:43})}});
    await page.goto('/admin/library');
    await expect(button(page,'Log session')).toBeVisible();
    await snapshot(page,'quick-continue-desktop');
    await page.setViewportSize({width:320,height:740});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await snapshot(page,'quick-continue-phone');
    await button(page,'Log session').click();
    await dialog.getByLabel('Session minutes').fill('37');
    await dialog.getByLabel('Playthrough').fill('2');
    await commit(page,button(dialog,'Save entry'));
    await expect(dialog).toHaveCount(0);
    await commit(page,button(page,'+1 · Read page 1'));
    await commit(page,button(page,'Listened again'));
    await commit(page,button(page,'Listened again'));
    const {state}=await read(api);
    expect(state.records.every(r=>r.status==='active')).toBe(true);
    expect(state.records[0].hours).toBe(43);
    expect(state.records[1].reading.position.value).toBe(1);
    expect(state.events[0]).toMatchObject({minutes:37,playthrough:2,kind:'session'});
    expect(state.events.filter(e=>e.kind==='listen')).toHaveLength(2);
  } finally {await write(api,{op:'restore',state:original.state});}
});

test('Same title across adaptations needs review and canceled Quick Add preserves the library',async({page})=>{
  const api=page.request,original=await read(api);
  const dialog=page.getByRole('dialog');
  try {
    await write(api,{op:'restore',state:emptyState()});
    const film={...suggestions[0],id:'manual:winter',type:'movies',title:'Frost',aliases:['Winter Orchard'],poster:'',provider:'manual',providerId:''};
    await write(api,{op:'save',work:film,patch:{status:'paused',notes:'keep'}});
    const start=await read(api);
    await page.goto(link);
    await button(dialog,'Continue').click();
    await expect(dialog.getByRole('heading',{name:'Check possible matches'})).toBeVisible();
    await dialog.getByRole('button',{name:/Frost/}).click();
    await expect(dialog.getByRole('combobox',{name:'What would you like to do?'})).toContainText('Paused');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page).not.toHaveURL(/quickAdd/);
    await page.goto(link+'&extra=bad');
    await expect(dialog.getByRole('alert')).toContainText('Unsupported link');
    expect((await read(api)).revision).toBe(start.revision);
  } finally {await write(api,{op:'restore',state:original.state});}
});

test('A lost one-tap response replays one play and Undo targets the original event',async({page})=>{
  const api=page.request,original=await read(api);
  try {
    const track={...suggestions[0],type:'music',id:'manual:track',title:'Evening',poster:'',provider:'manual',providerId:'',music:{kind:'track',credits:['Mira']}};
    await write(api,{op:'restore',state:emptyState()});
    await write(api,{op:'save',work:track,patch:{status:'active'}});
    await page.goto('/admin/library');
    const requests=[];
    await page.route('**/api/library',async route=>{
      if (route.request().method()!=='POST') return route.continue();
      requests.push(route.request().postDataJSON());
      if (requests.length===1) {
        const response=await route.fetch();
        expect(response.ok()).toBe(true);
        return route.abort();
      }
      return route.continue();
    });
    await button(page,'Listened again').click();
    await expect(page.getByRole('alert').first()).toBeVisible();
    await commit(page,button(page,'Listened again'));
    expect(requests[0]).toEqual(requests[1]);
    expect((await read(api)).state.events).toHaveLength(1);
    await commit(page,button(page,'Undo'));
    expect((await read(api)).state.events[0].deletedAt).toBeTruthy();
  } finally {await write(api,{op:'restore',state:original.state});}
});
