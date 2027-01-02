import {test,expect} from '@playwright/test';
import axe from 'axe-core';
import {emptyState} from '../../lib/library/model.ts';

const headers={Origin:'http://localhost:3211'};
const read=async api=>(await api.get('/api/library')).json();
const button=(page,name)=>page.getByRole('button',{name,exact:true});
async function restore(api,state){
  const {revision}=await read(api);
  const response=await api.post('/api/library',{headers,data:{command:{op:'restore',state},requestId:crypto.randomUUID(),revision}});
  expect(response.status()).toBe(200);
}

test('Samples are optional, global search is scoped, and covers distinguish tap from hold',async({page,request})=>{
  const api=page.request;
  expect((await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}})).ok()).toBeTruthy();
  const original=await read(api);
  try{
    const state=emptyState();
    state.preferences={visibleTypes:['tv','movies','books','music']};
    await restore(api,state);
    await page.goto('/admin/library');
    await page.getByText('Try a sample library',{exact:true}).click();
    expect((await read(api)).state.works).toHaveLength(0);
    await button(page,'Add private samples').click();
    await expect(page.getByText('Private samples added.')).toBeVisible();
    const sample=(await read(api)).state;
    expect(sample.records).toHaveLength(4);
    expect(sample.records.every(r=>r.visibility==='private')).toBeTruthy();
    expect((await read(request)).state.works).toHaveLength(0);
    await page.goto('/admin/library?view=collection&type=tv&status=all');
    await expect(page).toHaveTitle(/^TV shows · /);
    await expect(page.locator('main h1')).toHaveText('TV shows');
    // The server can stream the heading before the client installs shortcuts.
    await expect(page.locator('.az-library[data-library-ready=true]')).toBeVisible();
    await page.keyboard.press('Control+k');
    const search=page.getByRole('searchbox',{name:'Search all categories'});
    await expect(search).toBeFocused();
    await search.fill('Lena Lake');
    await expect(page.getByRole('dialog')).toContainText('The Green Gate');
    await search.press('Enter');
    await expect(page).toHaveTitle(/^Title details · /);
    expect(await page.title()).not.toContain('Green Gate');
    await expect(page.getByRole('heading',{name:'The Green Gate'})).toBeVisible();
    await page.goBack();
    const cover=button(page,'Night Platform');
    await cover.click();
    await expect(page.getByRole('heading',{name:'Night Platform'})).toBeVisible();
    await page.goBack();
    await page.setViewportSize({width:390,height:844});
    await expect(page.locator('.phone-dock')).toBeVisible();
    await cover.dispatchEvent('pointerdown',{isPrimary:true,button:0,pointerId:2,pointerType:'touch',clientX:40,clientY:60});
    await button(page,'Quick edit').click();
    const modal=page.getByRole('dialog',{name:'Quick edit'});
    await modal.getByLabel('Episode progress').fill('7');
    await button(modal,'Save changes').click();
    await expect(page.getByText('Title updated.')).toBeVisible();
    const changed=(await read(api)).state;
    expect(changed.records.find(r=>r.workId===sample.works.find(w=>w.type==='tv').id).episodes).toBe(7);
    expect(changed.events).toHaveLength(0);
    await expect(page).toHaveURL(/view=collection/);
    await button(page,'Search').click();
    await button(page,'Search all categories').click();
    await search.fill('Moon Library');
    await expect(page.getByRole('dialog')).toContainText('Quiet Satellites');
    await page.keyboard.press('Escape');
    await page.goto('/library?preview=visitor');
    await button(page,'Search library').click();
    await search.fill('Night Platform');
    await expect(page.getByRole('dialog')).toContainText('No matches');
    await expect(page.getByRole('dialog')).not.toContainText('Night Platform');
    const guest=await request.get('/library?view=collection&type=books&status=all');
    expect(guest.status()).toBe(200);
    expect(guest.headers()['cache-control']).toContain('no-store');
    expect(await guest.text()).not.toMatch(/Night Platform|Quiet Satellites|Lena Lake/);
    const health=await request.get('/api/health');
    expect(health.headers()['cache-control']).toContain('no-store');
    expect(health.headers()['set-cookie']).toBeUndefined();
    expect(health.status()).toBe(200);
    expect(await health.json()).toEqual({ready:true});
  }finally{await restore(api,original.state);}
});

test('Settings destinations preserve navigation, isolate controls and fit mobile',async({page})=>{
  const api=page.request;
  expect((await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}})).ok()).toBeTruthy();
  await page.goto('/admin/library');
  await page.getByRole('link',{name:'Settings',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Ratings'})).toBeVisible();
  await expect(page.locator('#data')).toBeHidden();
  const menu=page.getByRole('navigation',{name:'Settings sections'});
  for(const [label,id] of [['Library','reading'],['Profile','profile'],['Privacy','sharing'],['Integrations','connections'],['Data and backups','data']]){
    await menu.getByRole('link',{name:label,exact:true}).click();
    await expect(page.locator('#'+id)).toBeVisible();
    await expect(page.locator('main h1')).toHaveAccessibleName('Settings');
    await expect(page.locator('.settings-content > h2')).toHaveAccessibleName(label+' settings');
    await expect.poll(()=>page.title()).toContain(label+' settings');
  }
  await page.goBack();
  await expect(page.locator('#connections')).toBeVisible();
  await expect(page.locator('#data')).toBeHidden();
  await page.setViewportSize({width:390,height:844});
  await page.addScriptTag({content:axe.source});
  const issues=await page.evaluate(async()=>(await window.axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','best-practice']})).violations.map(v=>v.id));
  expect(issues).toEqual([]);
  const picker=page.getByRole('combobox',{name:'Settings section'});
  await picker.click();
  await page.getByRole('option',{name:'Profile',exact:true}).click();
  await expect(page.locator('#profile')).toBeVisible();
  await picker.click();
  await page.getByRole('option',{name:'Integrations',exact:true}).click();
  await expect(page.locator('#connections')).toBeVisible();
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:860});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:'work/review/phase20-'+width+'.png',style:'nextjs-portal{display:none!important}'});
  }
});
