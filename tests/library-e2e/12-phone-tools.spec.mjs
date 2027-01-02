import { expect } from '@playwright/test';
import axe from 'axe-core';
import { emptyLibraryTest as test } from '../fixtures/empty-library.mjs';
import { emptyState, applyCommand } from '../../lib/library/model.ts';

test.use({hasTouch:true});

const button=(root,name)=>root.getByRole('button',{name,exact:true});
const read=async page=>(await page.request.get('/api/library')).json();
const go=async(page,view)=>{
  await page.goto('/admin/library?view='+view);
  await page.locator('.az-library[data-library-ready=true]').waitFor();
  await page.locator('.phone-dock').waitFor();
};
const check=async (page,name)=>{
  await page.addScriptTag({content:axe.source});
  const issues=await page.evaluate(async()=>{
    const result=await window.axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']});
    return result.violations.map(v=>[v.id,v.nodes[0].target]);
  });
  expect.soft(issues,name).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
};

test.beforeEach(async({page,baseURL})=>{
  await page.setViewportSize({width:390,height:844});
  const headers={Origin:baseURL};
  const response=await page.request.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}});
  expect(response.ok()).toBe(true);
  let state=emptyState();
  const add=cmd=>{state=applyCommand(state,cmd,crypto.randomUUID());};
  const names=['North Star','Platform Five','Last Ferry','Silent Streets','Paper Fields','Low Tide','Hidden Harbor'];
  const kinds=['tv','games','books','movies','anime','music','comics'];
  for (const [i,title] of names.entries()) {
    const work={id:'manual:test'+i,title,type:kinds[i],poster:'',year:2024,genres:[],provider:'manual',providerId:'',sourceUrl:'',summary:'',episodes:null,seasons:null,
      ...(i===2&&{format:'Print',book:{authors:['Renée Clay'],pages:220}}),
      ...(i===5&&{music:{kind:'album',credits:['Fox Island']}})};
    add({op:'save',work,patch:{visibility:'private',status:i<3?'active':i===3?'backlog':'completed',...(i===0&&{episodes:3}),
      ...([1,5,6].includes(i)&&{favorite:1})}});
    if([0,2,5].includes(i))add({op:'log',work,collectionEffect:'unchanged',updateRating:false,event:{
      id:'event:test'+i,workId:work.id,visibility:'private',date:i===5?'2026-06-02':'2026-06-03',
      rating:4,review:i===2?'The ending is a surprise.':'',spoiler:i===2,
      kind:i===2?'completion':i===0?'episodes':'listen',episodeFrom:i===0?3:null,episodeTo:i===0?3:null,season:1,
      ...(i===2&&{pagesRead:18,chaptersRead:1}),
    }});
  }
  const removed={...state.works.find(w=>w.type==='movies'),id:'manual:old',title:'Removed Moon'};
  add({op:'save',work:removed,patch:{visibility:'private',favorite:1,status:'backlog'}});
  add({op:'remove',workId:removed.id,restore:false});
  add({op:'list',list:{id:'list:local',name:'After the last train',visibility:'private',description:'A shelf for the weekend.',workIds:['manual:test5','manual:test1','manual:test3']}});
  add({op:'workspace',visibleTypes:kinds.slice(0,-1),sections:['activity','shelves','continue','plans','diary'],layout:'bookshelf',accent:'monochrome'});
  const {revision}=await read(page);
  const result=await page.request.post('/api/library',{headers,data:{revision,command:{op:'restore',state},requestId:crypto.randomUUID()}});
  expect(result.status(),(await result.text()).slice(0,160)).toBe(200);
});
test('Phone Quick Add searches across enabled categories and saves a private game session once',async({page})=>{
  await go(page,'overview');
  const before=await read(page), dialog=page.getByRole('dialog');
  let lookups=0;
  page.on('request',r=>{if(/\/api\/library\/(catalog|books|music)/.test(r.url()))lookups++;});
  await button(page,'Add title').click();
  const field=dialog.getByRole('searchbox',{name:'Find a title'});
  await expect(dialog.getByRole('heading',{name:'Keep going'})).toBeVisible();
  await expect(dialog.getByRole('combobox',{name:'Category'})).toContainText('All categories');
  await field.fill('renee clay');
  await expect(dialog.getByRole('button',{name:/Last Ferry/})).toBeVisible();
  await field.fill('Fox Island');
  await expect(dialog.getByRole('button',{name:/Low Tide/})).toBeVisible();
  await field.fill('Hidden Harbor');
  await expect(dialog.getByRole('button',{name:/Hidden Harbor/})).toHaveCount(0);
  await field.fill('Removed Moon');
  await expect(dialog.getByRole('button',{name:/Removed Moon/})).toHaveCount(0);
  await field.fill('');
  await check(page,'quick add');
  await dialog.getByRole('button',{name:/North Star/}).click();
  await expect(dialog.getByLabel('From episode')).toHaveValue('4');
  await button(dialog,'Choose another title').click();
  await dialog.getByRole('button',{name:/Platform Five/}).click();
  await button(dialog,'30 min').click();
  await expect(dialog.getByLabel('Session minutes')).toHaveValue('30');
  await dialog.getByLabel('Session minutes').fill('34');
  expect(lookups).toBe(0);
  expect((await read(page)).revision).toBe(before.revision);
  await button(dialog,'Save entry').click();
  await expect(dialog).toHaveCount(0);
  const after=await read(page);
  expect(after.revision).toBe(before.revision+1);
  expect(after.state.events.at(-1)).toMatchObject({workId:'manual:test1',minutes:34,kind:'session',visibility:'private'});
  await button(page,'Undo').click();
  await expect(page.getByText('Progress restored.')).toBeVisible();
  expect((await read(page)).state.events.filter(e=>!e.deletedAt)).toHaveLength(3);
});

test('A manual entry keeps its search term and category and does not publish a title',async({page,request})=>{
  await go(page,'collection&status=all');
  const dialog=page.getByRole('dialog');
  await button(page,'Add title').click();
  await dialog.getByRole('searchbox',{name:'Find a title'}).fill('A Door in the Snow');
  await button(dialog,'Add manually').click();
  const category=dialog.getByRole('combobox',{name:'Category'});
  await category.click();
  await page.getByRole('option',{name:'Movies',exact:true}).click();
  await expect(dialog.getByLabel('Title',{exact:true})).toHaveValue('A Door in the Snow');
  await button(dialog,'Save privately for later').click();
  await expect(dialog).toHaveCount(0);
  await expect(button(page,'A Door in the Snow')).toBeVisible();
  expect((await read(page)).state.events).toHaveLength(3);
  expect((await (await request.get('/api/library')).json()).state.works).toHaveLength(0);
});
test('Diary tools keep the first entry in reach, respect spoilers and preserve the list cover gutter',async({page})=>{
  const revision=(await read(page)).revision;
  await page.setViewportSize({width:320,height:700});
  await go(page,'diary');
  const row=page.locator('.diary-entry').first();
  await expect(row).toBeVisible();
  expect((await row.boundingBox()).y).toBeLessThan(245);
  await expect(page.getByText('The ending is a surprise.')).toBeHidden();
  await expect(page.getByText(/Read 18 pages · 1 chapter/)).toBeVisible();
  await check(page,'diary');
  await page.getByText('Spoiler review',{exact:true}).click();
  await expect(page.getByText('The ending is a surprise.')).toBeVisible();
  await page.getByText('Search and filter',{exact:true}).click();
  await page.getByLabel('Search diary').fill('North Star');
  await button(page,'Apply filters').click();
  await expect(page.locator('.diary-entry')).toHaveCount(1);
  await page.getByRole('link',{name:'Clear diary filters'}).first().click();
  await expect(page.locator('.diary-entry')).toHaveCount(3);
  await button(page,'Calendar').click();
  await check(page,'calendar');
  expect((await page.getByRole('combobox',{name:'Month',exact:true}).boundingBox()).height).toBeGreaterThanOrEqual(44);
  await button(page,'2 June 2026 · 1 entry').click();
  await expect(page.locator('.diary-entry')).toHaveCount(1);
  await expect(page.locator('.diary-entry')).toContainText('Low Tide');
  await button(page,'Memories').click();
  await expect(page.getByLabel('Recap period')).toBeVisible();
  await check(page,'memories');
  const period=page.getByRole('combobox',{name:'Recap period'});
  await period.selectOption('2026');
  for(const width of [1024,390]){
    await page.setViewportSize({width,height:840});
    await expect(page.locator('.phone-dock')).toHaveCount(width<761?1:0);
    await expect(period).toBeVisible();
    await expect(period).toHaveValue('2026');
    await expect(page.getByText('Preview public recap')).toBeVisible();
  }
  await page.locator('.phone-dock').getByText('Lists').click();
  const link=page.locator('.list-preview');
  await expect(link).toContainText('After the last train');
  for (const width of [320,390,760]){
    await page.setViewportSize({width,height:740});
    await expect(link).toBeVisible();
    const space=await link.evaluate(el=>el.querySelector('h2').getBoundingClientRect().left-
      Math.max(...Array.from(el.querySelectorAll('[data-media-type]'),img=>img.getBoundingClientRect().right)));
    expect(space).toBeGreaterThanOrEqual(8);
  }
  await check(page,'lists');
  await link.click();
  await expect(page.locator('.collection-grid .poster-item')).toHaveCount(3);
  expect((await read(page)).revision).toBe(revision);
});

test('Phone appearance updates instantly, survives reload and leaves desktop, sharing and library data alone',async({page})=>{
  const before=await read(page);
  await go(page,'collection&status=all');
  await expect(page.locator('.collection-grid .poster-item')).toHaveCount(6);
  expect(await page.locator('.collection-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(3);
  await go(page,'settings&panel=appearance');
  const sw=name=>page.getByRole('switch',{name,exact:true});
  for (const name of ['Black-and-white covers','Tab labels','Large library covers'])await sw(name).click();
  await expect(page.getByRole('navigation',{name:'Library',exact:true}).getByRole('link',{name:'Home'})).toBeVisible();
  await check(page,'appearance');
  await go(page,'collection&status=all');
  const grid=page.locator('.collection-grid');
  await expect(grid).toBeVisible();
  expect(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(2);
  const art=page.locator('.poster-frame [data-media-type]').first();
  await expect(art).toHaveCSS('filter','grayscale(1)');
  await page.setViewportSize({width:1050,height:800});
  await expect(page.locator('.phone-dock')).toHaveCount(0);
  await expect(art).toHaveCSS('filter','none');
  await page.setViewportSize({width:390,height:844});
  await go(page,'settings&panel=appearance');
  await expect(sw('Tab labels')).not.toBeChecked();
  await button(page,'Reset phone display').click();
  await expect(sw('Tab labels')).toBeChecked();
  await expect(sw('Large library covers')).not.toBeChecked();
  await expect(sw('Black-and-white covers')).not.toBeChecked();
  expect((await read(page)).revision).toBe(before.revision);
});

test('Collection totals and favorites include all saved statuses and exclude hidden and removed titles',async({page})=>{
  const before=await read(page);
  await page.setViewportSize({width:320,height:700});
  await go(page,'collection&type=tv&status=active');
  await button(page,'TV shows').tap();
  const dialog=page.getByRole('dialog');
  await expect(button(dialog,'TV shows')).toHaveAttribute('aria-pressed','true');
  await expect(button(dialog,'All titles')).toContainText('6');
  await expect(button(dialog,'All titles')).toHaveAccessibleDescription('6 saved titles');
  await expect(button(dialog,'Movies')).toContainText('1');
  await expect(button(dialog,'Manga & Comics')).toHaveCount(0);
  await expect(button(dialog,'Favorites')).toContainText('2');
  await check(page,'collections');
  await button(dialog,'Favorites').tap();
  await expect(dialog).toHaveAccessibleName('Favorites');
  await expect(dialog).toContainText('Low Tide');
  await expect(dialog).toContainText('Platform Five');
  await expect(dialog).not.toContainText(/Hidden Harbor|Removed Moon/);
  await check(page,'favorites');
  await button(dialog,'Back to categories').click();
  await expect(button(dialog,'Favorites')).toBeFocused();
  await button(dialog,'Favorites').click();
  await dialog.getByRole('button',{name:/Low Tide/}).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Low Tide',exact:true}).first()).toBeVisible();
  await page.goBack();
  await expect(button(page,'TV shows')).toBeVisible();
  await expect(button(page,'In progress')).toHaveAttribute('aria-pressed','true');
  expect((await read(page)).revision).toBe(before.revision);
});

test('Phone display stays usable when storage is blocked',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError');}});
  });
  await go(page,'settings&panel=appearance');
  const mono=page.getByRole('switch',{name:'Black-and-white covers'});
  await mono.tap();
  await expect(mono).toBeChecked();
  await expect(page.getByText(/Changes last until you reload/)).toBeVisible();
  await page.locator('.phone-dock').getByText('Library').tap();
  await expect(page.locator('.poster-frame [data-media-type]').first()).toHaveCSS('filter','grayscale(1)');
  await page.reload();
  await expect(page.locator('.poster-frame [data-media-type]').first()).toHaveCSS('filter','none');
});

test('Quick Add keeps link preview accessible and moves focus to the selected title',async({page})=>{
  await page.setViewportSize({width:320,height:640});
  await go(page,'overview');
  const dialog=page.getByRole('dialog');
  await button(page,'Add title').tap();
  const link=dialog.locator('summary').filter({hasText:'Quick Add from a link'});
  await expect(link).toBeInViewport();
  await link.tap();
  await expect(dialog.getByLabel('Catalog link')).toBeVisible();
  await dialog.getByLabel('Catalog link').fill('https://example.test/no-catalog');
  await button(dialog,'Preview title').click();
  await expect(dialog.getByRole('alert')).toContainText('Unsupported link');
  await link.tap();
  await dialog.getByRole('button',{name:/North Star/}).tap();
  await expect(dialog.getByRole('heading',{name:'North Star'})).toBeFocused();
  await expect(dialog.getByRole('heading',{name:'North Star'})).toBeInViewport();
});

test('A diary search narrows calendar dates and a selected day can move to a different date range',async({page})=>{
  await go(page,'diary&q=North+Star');
  await button(page,'Calendar').tap();
  await expect(button(page,'2 June 2026 · 0 entries')).toBeDisabled();
  await button(page,'3 June 2026 · 1 entry').tap();
  // The search alone also has one row. Wait for the selected day's render
  // before editing the newly keyed filter form.
  await expect(page.locator('.diary-selection [role=status]')).toContainText('2026-06-03');
  await expect(button(page,'Calendar')).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('.phone-entry')).toHaveCount(1);
  await button(page,'Search and filter').tap();
  await page.getByLabel('Search diary').fill('');
  await page.getByLabel('From date').fill('2026-06-02');
  await page.getByLabel('Through date').fill('2026-06-02');
  await button(page,'Apply filters').click();
  await expect(page.locator('.phone-entry')).toHaveCount(1);
  await expect(page.locator('.phone-entry')).toContainText('Low Tide');
});

test('Active books offer a diary entry separately from an unsaved reading update',async({page})=>{
  const before=await read(page);
  await go(page,'overview');
  const dialog=page.getByRole('dialog');
  await button(page,'Add title').tap();
  await dialog.getByRole('button',{name:/Last Ferry/}).tap();
  await expect(dialog).toHaveAccessibleName('Reading progress');
  const readEntry=button(dialog,'Log a read');
  await expect(readEntry).toBeEnabled();
  await dialog.getByLabel('Current page').fill('78');
  await expect(readEntry).toBeDisabled();
  await dialog.getByLabel('Current page').fill('0');
  await dialog.getByLabel('Add a private note').fill('This is a draft.');
  await expect(readEntry).toBeDisabled();
  await dialog.getByLabel('Add a private note').fill('');
  await readEntry.tap();
  await expect(dialog.getByRole('heading',{name:'Last Ferry'})).toBeVisible();
  expect((await read(page)).revision).toBe(before.revision);
  await button(dialog,'Save entry').tap();
  await expect(dialog).toHaveCount(0);
  const after=await read(page);
  expect(after.revision).toBe(before.revision+1);
  expect(after.state.events.at(-1)).toMatchObject({workId:'manual:test2',kind:'completion',visibility:'private'});
  expect(after.state.records.find(r=>r.workId==='manual:test2').notes).not.toContain('This is a draft.');
});
