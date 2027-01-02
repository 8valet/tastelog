import { expect } from '@playwright/test';
import axe from 'axe-core';
import { emptyLibraryTest as test } from '../fixtures/empty-library.mjs';
import { suggestions } from '../fixtures/works.ts';
import { emptyState, applyCommand } from '../../lib/library/model.ts';

const button = (root, name) => root.getByRole('button', { name, exact: true });
const read = async page => (await page.request.get('/api/library')).json();
async function seed(page, baseURL) {
  await page.setViewportSize({width:390,height:840});
  const headers = {Origin:baseURL};
  const auth = await page.request.post('/api/library/auth', {headers,
    data:{email:'owner@library.test', password:'library-test-password'}});
  expect(auth.ok()).toBe(true);
  let state = emptyState();
  state.preferences = {visibleTypes:['movies','tv','music','games','books']};
  const titles = ['Night Line','Still Water','Room Nine','Cloud Cover','Paper Suns','Amber','Violet','Smoke','Fog','Hidden pages'];
  for (const [i,title] of titles.entries()) {
    const type = ['tv','games','music','movies','books','movies','movies','movies','movies','comics'][i];
    const work = {...suggestions[0], id:'manual:phone'+i, title, type, poster:'',
      ...(type === 'books' && {format:'Print',book:{authors:['Rae Green'],pages:240}}),
      ...(type === 'music' && {music:{kind:'album',credits:['Rain Valley']}})};
    state = applyCommand(state,{op:'save',work,patch:{
      status:i<2?'active':i<5?'completed':'backlog',
      favorite:i<5?i+1:null, visibility:'private', ...(i===0 && {episodes:4,season:1}),
    }},crypto.randomUUID());
    if (i === 3 || i === 4) {
      state = applyCommand(state,{op:'log',work,updateRating:false,event:{
        id:'event:phone'+i,workId:work.id,date:i===3?'2025-12-31':'2026-01-01',
        rating:4,review:i===3?'My winter pick':'Please hide this spoiler',spoiler:i===4,
        visibility:'private',episodeFrom:null,episodeTo:null,season:1,
        ...(i===4?{kind:'completion',pagesRead:22,chaptersRead:1}:{kind:'watch'}),
      }},crypto.randomUUID());
    }
  }
  state.preferences.defining = [0,1,3,4,2].map(i=>'manual:phone'+i);
  const revision = (await read(page)).revision;
  const result = await page.request.post('/api/library',{headers,data:{
    revision,requestId:crypto.randomUUID(),command:{op:'restore',state},
  }});
  expect(result.status(),(await result.text()).slice(0,180)).toBe(200);
  await page.goto('/admin/library');
  await expect(page.locator('.phone-dock')).toBeVisible();
}

async function pick(page, name) {
  await page.getByRole('link',{name:/^Settings( · .+)?$/}).click();
  const workspace = page.locator('#workspace');
  await expect(workspace.locator('.layout-picker')).toBeVisible();
  const labels=await workspace.locator('.layout-picker').evaluate(async picker=>
    (await window.axe.run(picker,{runOnly:['label-content-name-mismatch']})).violations.map(item=>item.id));
  expect(labels).toEqual([]);
  await workspace.getByRole('button',{name:new RegExp('^'+name+' ')}).click();
  await button(workspace,'Save workspace').click();
  await expect(page.locator('.az-library')).toHaveAttribute('data-layout',name.toLowerCase());
  // The Next dev tools launcher overlaps the Home tab in test builds.
  await page.addStyleTag({content:'nextjs-portal{pointer-events:none!important}'});
  await page.locator('.phone-dock').getByText('Home').click();
  await page.reload();
  await expect(page.locator('.phone-dock')).toBeVisible();
}

async function checkPhone(page) {
  await expect(page.getByText('Hidden pages',{exact:true})).toHaveCount(0);
  await expect(page.locator('.az-library')).toHaveAttribute('data-accent','monochrome');
  await page.addScriptTag({content:axe.source});
  for (const width of [320,390,760]) {
    await page.setViewportSize({width,height:800});
    const failures = await page.evaluate(async () => {
      const results = await window.axe.run(document, {runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']});
      return results.violations.map(v=>[v.id,v.nodes.map(n=>n.target).slice(0,2)]);
    });
    expect.soft(failures, 'Accessibility at '+width).toEqual([]);
    expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({width:390,height:844});
  const layout = await page.locator('.az-library').getAttribute('data-layout');
  await page.screenshot({path:'work/review/home-'+layout+'.png',style:'nextjs-portal{display:none!important}'});
}

test('Bookshelf is the private phone default, Spotlight and Journal persist independently of visitors',async({page,baseURL,request})=>{
  await seed(page,baseURL);
  const fan = page.getByRole('group',{name:'Defining favorites'});
  await expect(fan.getByRole('button')).toHaveCount(5);
  await expect(page.getByText('9 titles · 5 collections',{exact:true})).toBeVisible();
  await checkPhone(page);
  await button(fan,'Night Line').click();
  await expect(page.getByRole('heading',{name:'Night Line',exact:true}).first()).toBeVisible();
  await expect(page.locator('.phone-title-cover')).toBeVisible();
  await button(page,'Like title').click();
  await expect(button(page,'Like title')).toHaveAttribute('aria-pressed','true');
  await expect(page.getByText('Title updated.')).toBeVisible();
  await page.screenshot({path:'work/review/phone-title.png',style:'nextjs-portal,.toast{display:none!important}'});
  await page.goBack();
  await button(page,'Watched S1 E5').click();
  await expect(button(page,'Watched S1 E6')).toBeVisible();
  await button(page,'Undo').click();
  await expect(page.getByText('Progress restored.')).toBeVisible();
  await pick(page,'Spotlight');
  const lead = page.getByRole('region',{name:'Spotlight'});
  await expect(lead.getByRole('heading',{name:'Night Line'})).toBeVisible();
  await expect(button(lead,'Watched S1 E5')).toBeVisible();
  await button(lead,'Next pick · Still Water').click();
  await expect(lead.getByRole('heading',{name:'Still Water'})).toBeVisible();
  await button(lead,'Previous pick · Night Line').click();
  await expect(lead.getByRole('heading',{name:'Night Line'})).toBeVisible();
  await lead.getByRole('button',{name:/^Previous pick · .+/}).press('ArrowRight');
  await expect(lead.getByRole('heading',{name:'Still Water'})).toBeVisible();
  await button(lead,'Previous pick · Night Line').press('ArrowLeft');
  await checkPhone(page);
  await pick(page,'Journal');
  const journal = page.getByRole('region',{name:'Journal'});
  await expect(journal.getByText('Paper Suns',{exact:true}).first()).toBeVisible();
  await expect(journal).toContainText('Read 22 pages · 1 chapter');
  await expect(journal).not.toContainText('Please hide this spoiler');
  await button(journal,'Wed 31 December 2025 · 1 entry').click();
  await expect(journal).toContainText('Cloud Cover');
  await expect(journal).toContainText('My winter pick');
  await button(journal,'Previous week').click();
  await expect(journal).toContainText('No entries');
  await button(journal,'Next week').click();
  await expect(journal).toContainText('Cloud Cover');
  await checkPhone(page);
  await page.setViewportSize({width:1100,height:840});
  await expect(page.locator('.journal-filters')).toBeVisible();
  await expect(page.locator('.phone-dock')).toHaveCount(0);
  expect((await (await request.get('/api/library')).json()).state.records).toEqual([]);
});

test('Phone reading sheet holds unsaved input through an outage and commits one private update',async({page,baseURL,context})=>{
  await seed(page,baseURL);
  const work={...suggestions[0],title:'Midnight Atlas',type:'books',id:'manual:book35',format:'Print',
    poster:'',book:{authors:['Rae Green'],pages:496}};
  const {revision}=await read(page);
  const result=await page.request.post('/api/library',{headers:{Origin:baseURL},data:{
    revision,requestId:crypto.randomUUID(),command:{op:'save',work,patch:{status:'active',visibility:'private',notes:'Old note'}},
  }});
  expect(result.ok()).toBe(true);
  await page.reload();
  await expect(button(page,'+1 · Read page 1')).toBeVisible();
  await button(page,'Update reading progress').click();
  const sheet=page.getByRole('dialog',{name:'Reading progress'});
  await sheet.getByLabel('Current page').fill('117');
  await button(sheet,'Increase position').click();
  await expect(sheet.getByLabel('Current page')).toHaveValue('118');
  await sheet.getByLabel('Add a private note').fill('One more chapter.');
  await page.screenshot({path:'work/review/phone-progress.png',style:'nextjs-portal{display:none!important}'});
  await context.setOffline(true);
  await button(sheet,'Save progress').click();
  await expect(sheet.getByRole('alert')).toContainText('Unsaved');
  await context.setOffline(false);
  await expect(sheet.getByLabel('Add a private note')).toHaveValue('One more chapter.');
  await button(sheet,'Save progress').click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText('Page 118 of 496')).toBeVisible();
  const after=await read(page);
  expect(after.revision).toBe(revision+2);
  expect(after.state.records.find(r=>r.workId===work.id)).toMatchObject({notes:'Old note\n\nOne more chapter.',visibility:'private'});
  await button(page,'Undo').click();
  await expect(page.getByText('Progress restored.')).toBeVisible();
  expect((await read(page)).state.records.find(r=>r.workId===work.id).notes).toBe('Old note');
});

test('Offline browsing and private progress stay in memory until explicit confirmation',async({page,baseURL,context})=>{
  await seed(page,baseURL);
  const revision = (await read(page)).revision;
  await context.setOffline(true);
  await expect(page.getByText('You’re offline',{exact:true})).toBeVisible();
  await button(page,'Watched S1 E5').click();
  const draft = page.getByRole('region',{name:'Pending progress'});
  await expect(draft).toContainText('Night Line');
  await expect(button(draft,'Save progress')).toBeDisabled();
  await page.locator('.phone-dock').getByText('Library',{exact:true}).click();
  const segments=page.getByRole('group',{name:'Quick status'});
  await button(segments,'Up next').click();
  await expect(page.locator('.collection-grid .poster-item')).toHaveCount(4);
  await button(segments,'In progress').click();
  await expect(page.locator('.collection-grid .poster-item')).toHaveCount(2);
  await button(segments,'All').click();
  await expect(page.locator('.collection-grid .poster-item')).toHaveCount(9);
  await page.locator('.collection-grid [data-work-id="manual:phone0"]').click();
  await expect(page.getByRole('heading',{name:'Night Line'}).first()).toBeVisible();
  await expect(page.getByText('Failed to fetch')).toHaveCount(0);
  await context.setOffline(false);
  await expect(button(draft,'Save progress')).toBeEnabled();
  expect((await read(page)).revision).toBe(revision);
  await button(draft,'Save progress').click();
  await expect(draft).toHaveCount(0);
  await expect(page.getByText('Private progress saved.')).toBeVisible();
  const saved = await read(page);
  expect(saved.revision).toBe(revision+1);
  expect(saved.state.events.filter(e=>e.workId==='manual:phone0')).toMatchObject([{visibility:'private',episodeTo:5}]);
});

test('A stale offline update cannot overwrite a change on another device',async({page,baseURL,context})=>{
  await seed(page,baseURL);
  const {revision}=await read(page);
  await context.setOffline(true);
  await button(page,'Watched S1 E5').click();
  const draft=page.getByRole('region',{name:'Pending progress'});
  await expect(draft).toContainText('Watched S1 E5');
  await context.setOffline(false);
  const edit=await page.request.post('/api/library',{headers:{Origin:baseURL},data:{
    revision, requestId:crypto.randomUUID(), command:{op:'edit',workId:'manual:phone0',patch:{episodes:7}},
  }});
  expect(edit.ok()).toBe(true);
  await button(draft,'Save progress').click();
  await expect(draft).toContainText('Your library changed');
  await expect(button(draft,'Save progress')).toBeDisabled();
  await button(draft,'Discard').click();
  await expect(draft).toHaveCount(0);
  await expect(button(page,'Watched S1 E8')).toBeVisible();
  expect((await read(page)).revision).toBe(revision+1);
});
