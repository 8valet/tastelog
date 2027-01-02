import {openEditor} from '../fixtures/editor.mjs';
import { test, expect } from '@playwright/test';
import { suggestions } from '../fixtures/works.ts';
import { backupSchema, exportBackup } from '../../lib/library/model.ts';
import { restoredLibrary } from '../../lib/library/backup.ts';

const headers = { Origin: 'http://localhost:3211' };
const read = async api => (await api.get('/api/library')).json();
async function write(api,command) {
  const {revision} = await read(api);
  const response = await api.post('/api/library',{headers,data:{command,revision,requestId:crypto.randomUUID()}});
  expect(response.status(),await response.text()).toBe(200);
}
const action = (target,name) => target.getByRole('button',{name,exact:true});
async function choose(page,name,option) {
  await page.getByRole('combobox',{name,exact:true}).click();
  await page.getByRole('option',{name:option,exact:true}).click();
}
async function commit(page,name) {
  const response = page.waitForResponse(r=>r.url().endsWith('/api/library') && r.request().method()==='POST');
  await action(page,name).click();
  expect((await response).ok()).toBe(true);
  await expect(page.getByText('Saving…',{exact:true})).toHaveCount(0);
}
test('Two editions and a comic with the same name remain distinct', async ({page})=>{
  const api=page.request, title='The Glass Orchard';
  await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}});
  const original=(await read(api)).state;
  try {
    await write(api,{op:'restore',state:{works:[],records:[],events:[],lists:[],applied:[]}});
    await page.setViewportSize({width:390,height:844});
    await page.goto('/admin/library');
    const modal=page.getByRole('dialog');
    for (const format of ['Print','Audiobook','Comics']) {
      await page.getByRole('button',{name:/^Add (your first )?title$/}).click();
      await modal.getByRole('combobox',{name:'Category'}).click();
      const category = format==='Comics'?'Manga & Comics':'Books';
      const option=page.getByRole('option',{name:category,exact:true});
      await expect(option).toBeVisible();
      await option.click();
      if (await action(modal,'Add manually').count()) await action(modal,'Add manually').click();
      await modal.getByLabel('Title',{exact:true}).fill(title);
      await choose(page,'Format',format);
      if(format!=='Comics'){
        await modal.getByLabel('Authors',{exact:false}).fill('Renée Ávila\nKai North');
        if(format==='Print'){
          await modal.getByLabel('Edition label').fill('Paperback');
          await modal.getByLabel('Pages', {exact:false}).fill('300');
        }
      }
      await action(modal,'Continue').click();
      if(format==='Audiobook') await action(modal,'Add as a separate edition').click();
      await commit(page,'Save entry');
      await expect(modal).toHaveCount(0);
    }
    await page.reload();
    const {state}=await read(api);
    expect(new Set(state.works.map(w=>w.id)).size).toBe(3);
    expect(state.works.map(w=>w.type)).toEqual(['books','books','comics']);
    expect(state.works.map(w=>w.format)).toEqual(['Print','Audiobook','Comics']);
    expect(state.records.every(r=>r.visibility==='private')).toBe(true);
    await page.goto('/admin/library?view=collection&type=books&status=all&q=avila');
    await expect(page.locator('.poster-title')).toHaveCount(2);
    await expect(action(page,'Books')).toBeInViewport();
    await expect(page.getByRole('heading',{name:'Books',exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:'work/review/books-mobile.png',style:'nextjs-portal{display:none !important}'});
    await openEditor(page,page.locator('.poster-button').filter({hasText:title}).first());
    await expect(modal.getByText(/Renée Ávila/).first()).toBeVisible();
    await action(modal,'Close').click();
    await action(page,'Add title').click();
    await expect(modal.getByRole('combobox',{name:'Category'})).toContainText('Books');
    await action(modal,'Close').click();
  } finally { await write(api,{op:'restore',state:original}); }
});

test('progress, quotes, goals, rereads and private restore survive edition changes',async({page,request})=>{
  const api=page.request;
  await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}});
  const original=(await read(api)).state;
  const book={...suggestions[0],id:'manual:birch',type:'books',title:'House of Birch',poster:'',format:'Print',
    book:{authors:['Renée Ávila'],edition:'Paperback',pages:300}};
  const dialog=page.getByRole('dialog');
  async function open(){
    await page.goto('/admin/library?view=collection&type=books&status=all');
    await openEditor(page,action(page,book.title));
  }
  try {
    await write(api,{op:'restore',state:{works:[],records:[],events:[],lists:[],applied:[]}});
    await write(api,{op:'save',work:book,patch:{visibility:'public',status:'active',notes:'PRIVATE NOTE'}});
    await open();
    await dialog.getByLabel('Current page').fill('40');
    await action(dialog,'Add quote').click();
    await dialog.getByLabel('Quote',{exact:true}).fill('PRIVATE WORDS');
    await dialog.getByLabel('Page or time',{exact:false}).fill('p. 39');
    await commit(page,'Save reading details');
    await page.screenshot({path:'work/review/reading-details.png',style:'nextjs-portal{display:none !important}'});
    await page.goto('/admin/library');
    await expect(page.getByText(/Page 40 of 300/)).toBeVisible();
    await page.goto('/admin/library?view=settings');
    await page.getByLabel('Reading year').fill('2025');
    await page.getByLabel('Target reads').fill('12');
    await commit(page,'Save reading goal');
    for(const [i,date] of ['2025-01-05','2025-12-14'].entries()){
      await open();
      await action(dialog,i===0?'Log a read':'Reread').click();
      await dialog.locator('input[type=date]').fill(date);
      await commit(page,'Save entry');
      await expect(dialog).toHaveCount(0);
    }
    await page.goto('/admin/library');
    await expect(page.getByText('2 of 12 reads · 1 distinct edition')).toBeVisible();
    await page.goto('/admin/library?view=diary&type=books');
    await action(page,'Edit').first().click();
    await expect(dialog.locator('input[type=date]')).toHaveJSProperty('required',true);
    await action(dialog,'Close').click();
    const visitor=(await read(request)).state;
    expect(visitor.events).toHaveLength(0);
    expect(visitor.records[0].status).toBe('active');
    expect(JSON.stringify(visitor)).not.toMatch(/PRIVATE WORDS|PRIVATE NOTE|readingGoal|position|quotes/);
    await open();
    await action(dialog,'Edit metadata / match catalog').click();
    await dialog.getByText('Edit title metadata').click();
    await choose(page,'Format','Audiobook');
    await dialog.getByLabel('Duration in seconds',{exact:false}).fill('7200');
    await action(dialog,'Save metadata').click();
    await expect(dialog.getByText(/cannot keep your current position/)).toBeVisible();
    await dialog.getByLabel(/Clear my position/).check();
    await commit(page,'Save metadata');
    await open();
    await expect(dialog.getByLabel('Elapsed seconds')).toHaveValue('');
    await dialog.getByLabel('Elapsed seconds').fill('900');
    await commit(page,'Save reading details');
    const other={...suggestions[0],id:'manual:film',type:'movies',title:'Birch Grove',poster:''};
    await write(api,{op:'save',work:other,patch:{status:'completed',visibility:'public'}});
    await write(api,{op:'list',list:{id:'list:birch',name:'Woodlands',description:'',visibility:'public',workIds:[book.id,other.id]}});
    await write(api,{op:'profile-publish',profile:{name:'Kai',bio:''}});
    await write(api,{op:'shelves',featured:{listId:'list:birch',workIds:[book.id,other.id],caption:'Favorites'},rightNow:[]});
    const snapshot=backupSchema.parse(JSON.parse(JSON.stringify(exportBackup((await read(api)).state))));
    await write(api,{op:'restore',state:{works:[],records:[],events:[],lists:[],applied:[]}});
    await write(api,{op:'restore',state:restoredLibrary(snapshot.state,false)});
    const restored=(await read(api)).state;
    expect(restored.records[0].reading).toMatchObject({position:{unit:'seconds',value:900},quotes:[{text:'PRIVATE WORDS'}]});
    expect(restored.events.map(e=>e.date)).toEqual(['2025-01-05','2025-12-14']);
    expect(restored.preferences.readingGoal.target).toBe(12);
    expect(restored.lists[0].workIds).toEqual([book.id,other.id]);
    expect((await read(request)).state.works).toEqual([]);
    await page.goto('/admin/library?view=collection&type=books&q=avila&status=all');
    await expect(action(page,book.title)).toBeVisible();
  } finally {await write(api,{op:'restore',state:original});}
});

if(process.env.LIBRARY_BOOKS_FIXTURES==='1') test('An ambiguous catalog result cannot overwrite a hand-entered edition',async({page})=>{
  const api=page.request;
  await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}});
  const original=(await read(api)).state;
  const book={...suggestions[0],id:'manual:catalog-book',type:'books',title:'My Birch Edition',poster:'',
    format:'Print',book:{authors:['R. Ávila'],publisher:'Hand Press',edition:'Signed',pages:300}};
  try {
    await write(api,{op:'restore',state:{works:[],records:[],events:[],lists:[],applied:[]}});
    await write(api,{op:'save',work:book,patch:{status:'active'}});
    await write(api,{op:'reading',workId:book.id,reading:{position:{unit:'pages',value:40},quotes:[{text:'Private passage',reference:''}]}});
    await write(api,{op:'list',list:{id:'list:editions',name:'Editions',description:'',visibility:'private',workIds:[book.id]}});
    await write(api,{op:'log',work:book,collectionEffect:'unchanged',updateRating:false,event:{id:'event:birch',workId:book.id,
      date:'2025-08-01',kind:'completion',visibility:'private',review:'',spoiler:false,rating:4,episodeFrom:null,episodeTo:null,season:1}});
    await page.goto('/admin/library?view=collection&type=books&status=all');
    await openEditor(page,action(page,book.title));
    await action(page,'Edit metadata / match catalog').click();
    await page.getByText('Edit title metadata').click();
    await page.getByText('Look up an edition on Open Library').click();
    const search=page.getByLabel('Title, author or ISBN');
    await search.fill('House of Birch');
    await action(page,'Search Open Library').click();
    await expect(page.locator('.edition-option')).toHaveCount(2);
    await page.locator('.edition-option').first().click();
    await expect(page.getByText(/Your entry · My Birch Edition/)).toBeVisible();
    expect((await read(api)).state.works[0].book.openLibrary).toBeUndefined();
    await action(page,'Confirm edition link').click();
    await search.fill('Outage');
    await action(page,'Search Open Library').click();
    await expect(page.getByText(/Your draft is still here/)).toBeVisible();
    await expect(action(page,'Cancel link to OL111M')).toBeVisible();
    await commit(page,'Save metadata');
    const {state}=await read(api);
    expect(state.works[0]).toMatchObject({...book,book:{...book.book,openLibrary:{work:'OL111W',edition:'OL111M'}}});
    expect(state.records[0].reading.position.value).toBe(40);
    expect(state.records[0].reading.quotes[0].text).toBe('Private passage');
    expect(state.lists[0].workIds).toEqual([book.id]);
    expect(state.events[0].workId).toBe(book.id);
  } finally {await write(api,{op:'restore',state:original});}
});
