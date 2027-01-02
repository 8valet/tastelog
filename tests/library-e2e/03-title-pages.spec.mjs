import {test,expect} from '@playwright/test';
import {suggestions} from '../fixtures/works.ts';
import {emptyState} from '../../lib/library/model.ts';

const headers={Origin:'http://localhost:3211'};
const read=async api=>(await api.get('/api/library')).json();
const link='/admin/library?view=title&work=manual%3Amonthly';
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});

async function write(api,command) {
  const {revision}=await read(api);
  const r=await api.post('/api/library',{headers,data:{command,revision,requestId:crypto.randomUUID()}});
  expect(r.status(),await r.text()).toBe(200);
}

test('Title links, progress, keyboard editing and public scope survive navigation',async({page,request})=>{
  const api=page.request;
  expect((await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}})).ok()).toBeTruthy();
  const original=await read(api);
  const work={...suggestions[0],id:'manual:monthly',title:'The Last Platform',type:'tv',poster:'',summary:'A mystery unfolds on the night train.'};
  try{
    await write(api,{op:'restore',state:emptyState()});
    await write(api,{op:'save',work,patch:{visibility:'private',status:'active',rating:4,notes:'PRIVATE OWNER TEXT'}});
    await write(api,{op:'identity',defining:[work.id],targets:[]});
    await page.goto('/admin/library');
    await page.locator('.signature-row button').first().click();
    await expect(page).toHaveURL(/view=title/);
    await expect(page.getByRole('heading',{name:work.title})).toBeFocused();
    await expect(page.getByText(work.summary)).toBeVisible();
    await page.goBack();
    await expect(page.locator('.signature-row button')).toBeVisible();
    await page.goForward();
    await page.reload();
    await button(page,'Quick edit').click();
    await page.keyboard.press('Escape');
    await expect(button(page,'Quick edit')).toBeFocused();
    await button(page,'Quick edit').click();
    const modal=page.getByRole('dialog',{name:'Quick edit'});
    await modal.getByText('Private release date',{exact:true}).click();
    await modal.getByLabel('Release date',{exact:true}).fill('2099-06-09');
    await modal.getByLabel('Like privately').check();
    await button(modal,'Save changes').click();
    await expect(modal).toHaveCount(0);
    const updated=(await read(api)).state;
    expect(updated.records[0]).toMatchObject({liked:true,notes:'PRIVATE OWNER TEXT',visibility:'private'});
    expect(updated.events).toHaveLength(0);
    expect(updated.records[0].releaseDate).toBe('2099-06-09');
    await button(page,'Watched S1 E1').click();
    await expect(button(page,'Undo')).toBeVisible();
    await expect(page.locator('[data-logged=true]')).toHaveCount(1);
    for(const width of [320,360,390,430,768,1024,1280,1440,1920]){
      await page.setViewportSize({width,height:width<=430?844:920});
      await page.waitForFunction(m=>!!document.querySelector('.phone-dock')===m,width<=760);
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      if(width===390||width===1280)await page.screenshot({path:'work/review/title-'+width+'.png',style:'nextjs-portal{display:none!important}'});
    }
    await page.goto('/admin/library');
    await page.getByRole('link',{name:'My insights'}).click();
    await expect(page.getByText('2099-06-09')).toBeVisible();
    expect(await page.locator('.day-map span').count()).toBe(84);
    const category=page.getByRole('combobox',{name:'Category',exact:true});
    await category.click();
    await page.getByRole('option',{name:'Movies',exact:true}).click();
    await expect(page.getByText('2099-06-09')).toHaveCount(0);
    await category.click();
    await page.getByRole('option',{name:'All categories',exact:true}).click();
    const download=page.waitForEvent('download');
    await button(page,'Download reminder for '+work.title).click();
    expect((await download).suggestedFilename()).toBe('release-2099-06-09.ics');
    const visitor=link.replace('/admin','')+'&preview=visitor';
    await page.goto(visitor);
    await expect(page.getByText('Title unavailable')).toBeVisible();
    expect((await request.get('/api/library?work=manual:monthly')).status()).toBe(404);
    await write(api,{op:'edit',workId:work.id,patch:{visibility:'public'}});
    await page.reload();
    await expect(page.getByText(work.summary)).toBeVisible();
    await expect(button(page,'Quick edit')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('PRIVATE OWNER TEXT');
    await expect(page.locator('.episode-progress')).toHaveCount(0);
    await page.goto(link);
    await expect(button(page,'Quick edit')).toBeEnabled();
  } finally {await write(api,{op:'restore',state:original.state});}
});

test('Spotlight advances once and Undo restores the active episode without changing the rating',async({page})=>{
  const api=page.request;
  expect((await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}})).ok()).toBeTruthy();
  const original=await read(api);
  try{
    await write(api,{op:'restore',state:emptyState()});
    await write(api,{op:'workspace',visibleTypes:['tv'],sections:['continue'],layout:'spotlight'});
    await write(api,{op:'save',work:{...suggestions[0],type:'tv',poster:''},patch:{status:'active',rating:4}});
    await page.goto('/admin/library');
    const lead=page.getByRole('region',{name:'Spotlight'});
    await button(lead,'Watched S1 E1').click();
    await expect(button(lead,'Watched S1 E2')).toBeVisible();
    await button(page,'Undo').click();
    await expect(page.getByText('Progress restored.')).toBeVisible();
    expect((await read(api)).state.records[0]).toMatchObject({rating:4,episodes:0});
  }finally{await write(api,{op:'restore',state:original.state});}
});

test('CSV review stays local until confirmation and cannot import a second copy',async({page})=>{
  const api=page.request;
  expect((await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}})).ok()).toBeTruthy();
  const original=await read(api);
  try{
    await write(api,{op:'restore',state:emptyState()});
    await page.goto('/admin/library?view=settings');
    await page.getByText('Import titles from CSV or MyAnimeList XML',{exact:true}).click();
    await page.getByLabel('Preview CSV').setInputFiles({name:'example.csv',mimeType:'text/csv',
      buffer:Buffer.from('Name,Year,Watched Date,Rating\nCity Train,2024,2025-02-03,4\nCity Train,2024,2025-02-02,3')});
    await expect(page.getByText(/Repeated in file/)).toBeVisible();
    await page.getByRole('checkbox',{name:/City Train/}).first().check();
    expect((await read(api)).state.records).toHaveLength(0);
    await button(page,'Import 1 privately').click();
    await expect(page.getByText('Imported privately.')).toBeVisible();
    await expect(page.getByRole('checkbox',{name:/City Train/}).first()).toBeDisabled();
    const {state}=await read(api);
    expect(state.records).toHaveLength(1);
    expect(state.events[0]).toMatchObject({date:'2025-02-03',visibility:'private',rating:4});
    await page.getByRole('checkbox',{name:/Match additional dates/}).check();
    await page.getByRole('checkbox',{name:/City Train.*Private diary only/}).check();
    await button(page,'Import 1 privately').click();
    await expect(page.getByRole('checkbox',{name:/City Train/}).last()).toBeDisabled();
    await expect.poll(async()=>(await read(api)).state.events.length).toBe(2);
    const result=(await read(api)).state;
    expect(result.records).toEqual(state.records);
    expect(result.events[1]).toMatchObject({workId:state.records[0].workId,date:'2025-02-02',rating:3,visibility:'private'});
  }finally{await write(api,{op:'restore',state:original.state});}
});

test('Reviewed XML keeps only anime and manga fields and refuses document types',async({page})=>{
  const api=page.request;
  expect((await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}})).ok()).toBeTruthy();
  const original=await read(api);
  try{
    await write(api,{op:'restore',state:emptyState()});
    await page.goto('/admin/library?view=settings');
    await page.getByText('Import titles from CSV or MyAnimeList XML',{exact:true}).click();
    const upload=xml=>page.getByLabel('Preview CSV').setInputFiles({name:'test.xml',mimeType:'application/xml',buffer:Buffer.from(xml)});
    await upload('<!DOCTYPE myanimelist><myanimelist/>');
    await expect(page.getByText(/without document types/)).toBeVisible();
    await upload('<myanimelist><myinfo>EXCLUDED_DATA</myinfo><anime><series_title><![CDATA[Train Sky]]></series_title><my_status>Watching</my_status><my_score>9</my_score><my_watched_episodes>6</my_watched_episodes></anime><manga><manga_title>Rainy Street</manga_title><my_status>On-Hold</my_status><my_read_chapters>14</my_read_chapters></manga></myanimelist>');
    for(const title of [/Train Sky/,/Rainy Street/])await page.getByRole('checkbox',{name:title}).check();
    await button(page,'Import 2 privately').click();
    await expect(page.getByText('Imported privately.')).toBeVisible();
    const {state}=await read(api);
    expect(state.records[0]).toMatchObject({episodes:6,rating:4.5,visibility:'private',status:'active'});
    expect(state.records[1]).toMatchObject({chapter:14,status:'paused',visibility:'private'});
    expect(JSON.stringify(state)).not.toContain('EXCLUDED_DATA');
  }finally{await write(api,{op:'restore',state:original.state});}
});

test('A Saudi calendar needs explicit confirmation and reminders stay private',async({page,request})=>{
  const api=page.request;
  expect((await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}})).ok()).toBeTruthy();
  const original=await read(api);
  try{
    await write(api,{op:'restore',state:emptyState()});
    const work={...suggestions[0],title:'Winter Orchard',type:'movies',year:2027,poster:''};
    await write(api,{op:'save',work,patch:{visibility:'public'}});
    await page.setViewportSize({width:390,height:844});
    await page.goto('/admin/library?view=insights');
    await page.getByText(/Upcoming releases · 0/).click();
    await page.getByText('Review regional dates',{exact:true}).click();
    const date=await page.evaluate(()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10));
    const row={title:work.title,type:work.type,year:work.year,date,region:'SA',confirmed:true};
    await page.getByLabel('Calendar file').setInputFiles({name:'dates.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([row,{...row,region:'GB',date:'2099-01-09'}]))});
    await page.getByLabel('Release region').selectOption('SA');
    await expect(page.getByText('1 confirmed matches without saved dates')).toBeVisible();
    expect((await read(api)).state.records[0].releaseDate).toBeUndefined();
    await page.getByRole('checkbox',{name:/Show today/}).check();
    await button(page,'Save date for Winter Orchard').click();
    await expect(page.getByText('Private release date saved.')).toBeVisible();
    expect((await read(api)).state.records[0].releaseDate).toBe(date);
    expect(JSON.stringify((await read(request)).state)).not.toContain('releaseDate');
    await page.goto('/admin/library');
    await expect(page.getByRole('complementary',{name:'Release reminders'})).toContainText('Winter Orchard');
    await page.goto('/library?preview=visitor');
    await expect(page.getByRole('heading',{name:'My insights'})).toHaveCount(0);
    await expect(page.getByText('Today and tomorrow')).toHaveCount(0);
  }finally{await write(api,{op:'restore',state:original.state});}
});
