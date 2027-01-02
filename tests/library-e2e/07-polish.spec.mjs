import {test,expect} from '@playwright/test';
import {suggestions} from '../fixtures/works.ts';
import {emptyState,applyCommand} from '../../lib/library/model.ts';

const headers={Origin:'http://localhost:3211'};
const read=async api=>(await api.get('/api/library')).json();
async function restore(api,state){
  const {revision}=await read(api);
  const response=await api.post('/api/library',{headers,data:{command:{op:'restore',state},requestId:crypto.randomUUID(),revision}});
  expect(response.status(),(await response.text()).slice(0,120)).toBe(200);
}

import {similarWorks} from '../../lib/library/quick-add.ts';

const button=(area,name)=>area.getByRole('button',{name,exact:true});
const movie=(title,i)=>({...suggestions[0],title,id:'manual:trial'+i,poster:''});
const settings=panel=>'/admin/library?view=settings&panel='+panel;
async function fixture(page){
  const api=page.request;
  expect((await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}})).ok()).toBeTruthy();
  const original=await read(api);
  let state=emptyState();
  state.preferences={visibleTypes:['movies','tv','music'],layout:'spotlight'};
  for(const [i,title] of ['Winter Bell','Spring Light','Summer Song','Autumn Shore'].entries()){
    const work=movie(title,i);
    state=applyCommand(state,{op:'save',work,patch:{status:i===2?'backlog':'active',visibility:i===3?'public':'private',favorite:i+1}},crypto.randomUUID());
  }
  await restore(api,state);
  return {state,api,cleanup:()=>restore(api,original.state)};
}

test('Owner art, private cards, live layout order and public profile remain separate',async({page,request})=>{
  const {api,cleanup}=await fixture(page);
  try{
    await page.goto(settings('library'));
    const rows=page.locator('#workspace fieldset').filter({hasText:'Home sections'}).locator('.choice-row');
    await rows.first().locator('.drag-dot').dragTo(rows.nth(1));
    const top=page.locator('.order-preview [data-preview]').first();
    await expect(top).toHaveAttribute('data-preview','continue');
    await button(page,'Save workspace').click();
    await expect.poll(async()=>(await read(api)).state.preferences.sections?.[0]).toBe('continue');
    await page.goto(settings('profile'));
    const canvas=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=300;return c.toDataURL().split(',')[1];});
    const photo={name:'cover.png',mimeType:'image/png',buffer:Buffer.from(canvas,'base64')};
    await page.getByLabel('Display name').fill('Four Seasons');
    await page.getByLabel('Tagline',{exact:true}).fill('A private year');
    await page.getByLabel('Upload banner').setInputFiles(photo);
    await expect(page.locator('.profile-banner')).toHaveJSProperty('naturalWidth',1600);
    await page.getByLabel('Banner position').fill('72');
    await page.getByLabel('Milestones',{exact:true}).check();
    await page.getByLabel('Library counts',{exact:true}).check();
    await page.getByText('Showcase and shelf labels',{exact:true}).click();
    await page.getByLabel('Movies shelf',{exact:true}).fill('Seasons on film');
    await page.getByText('Share a profile card',{exact:true}).click();
    const download=page.waitForEvent('download');
    await button(page,'Download profile card').click();
    expect((await download).suggestedFilename()).toBe('tastelog-profile.png');
    await button(page,'Save privately').click();
    await expect.poll(async()=>(await read(api)).state.preferences.draft?.focus).toBe(72);
    expect((await read(request)).state.publishedProfile).toBeUndefined();
    await page.goto('/admin/library?view=title&work=manual%3Atrial3');
    await page.getByText('Customize artwork',{exact:true}).click();
    await button(page,'Illustrated cover 5').click();
    await page.getByLabel('Upload backdrop').setInputFiles(photo);
    await expect(page.locator('.art-sample .wide-art')).toBeVisible();
    await page.getByLabel('Upload cover').setInputFiles(photo);
    await expect(page.locator('.art-sample > img')).toHaveJSProperty('naturalWidth',540);
    await button(page,'Save artwork').click();
    await expect.poll(async()=>(await read(api)).state.preferences.artwork?.length).toBe(1);
    await page.reload();
    await expect(page.locator('.work-banner .wide-art')).toBeVisible();
    await expect(page.locator('.work-cover')).toHaveAttribute('src',/^data:image/);
    expect(JSON.stringify(await read(request))).not.toContain('data:image');
    await page.goto(settings('profile'));
    await button(page,'Publish profile').click();
    await expect.poll(async()=>(await read(request)).state.publishedProfile?.tagline).toBe('A private year');
    const guest=await read(request);
    expect(guest.state.preferences).toBeUndefined();
    expect(guest.state.records).toHaveLength(1);
    await page.goto('/library?preview=visitor');
    await expect(page.locator('.profile-highlights')).toContainText('1 title');
    await expect(page.locator('.profile-highlights')).not.toContainText('4 titles');
    await expect(page.locator('.profile-banner')).toBeVisible();
    for(const width of [320,390,1280]){
      await page.setViewportSize({width,height:880});
      for(const url of ['/admin/library',settings('profile'),settings('library')]){
        await page.goto(url);
        await expect(page.locator('.az-library')).toBeVisible();
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
    }
  }finally{await cleanup();}
});

test('Batch status undo is private and atomic, search recalls titles, shortcuts stay scoped',async({page})=>{
  const {api,state,cleanup}=await fixture(page);
  try{
    const changes=[0,3].map(i=>({workId:state.works[i].id,status:'completed'}));
    expect(()=>applyCommand(state,{op:'batch-status',changes},crypto.randomUUID())).toThrow();
    expect(similarWorks(state.works,movie('The Winterbell (2022)',6))).toHaveLength(1);
    await page.goto('/admin/library?view=collection&status=all&type=movies');
    await button(page,'Edit multiple titles').click();
    const dialog=page.getByRole('dialog');
    await expect(dialog.getByText(/Autumn Shore/)).toHaveCount(0);
    await dialog.getByLabel('New status').selectOption('paused');
    await button(dialog,'Select page').click();
    await button(dialog,'Update 3 titles').click();
    await expect(button(page,'Undo')).toBeVisible();
    expect((await read(api)).state.records.map(r=>r.status)).toEqual(['paused','paused','paused','active']);
    await page.keyboard.press('Alt+z');
    await expect.poll(async()=>(await read(api)).state.records.map(r=>r.status)).toEqual(state.records.map(r=>r.status));
    await page.keyboard.press('Control+k');
    const input=page.getByLabel('Search all categories');
    await input.fill('winter');
    await input.press('Enter');
    await expect(page).toHaveURL(/view=title/);
    await page.keyboard.press('Control+k');
    await expect(button(page,'Reopen Winter Bell')).toBeVisible();
    await button(page,'Clear history').click();
    await expect(page.locator('.find-history')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Alt+n');
    await expect(dialog).toBeVisible();
    await button(dialog,'Add manually').click();
    await dialog.getByLabel('Title',{exact:true}).fill('The Winterbell (2022)');
    await button(dialog,'Save privately for later').click();
    await expect(dialog.getByText('Check possible matches')).toBeVisible();
    await button(dialog,'Cancel').click();
    await button(dialog,'Add manually').click();
    await dialog.getByLabel('Title',{exact:true}).fill('Falling Rain');
    await button(dialog,'Save privately for later').click();
    await expect(button(page,'Undo')).toBeVisible();
    const after=(await read(api)).state;
    expect(after.events).toHaveLength(0);
    expect(after.records.at(-1)).toMatchObject({visibility:'private',status:'backlog'});
  }finally{await cleanup();}
});
