import {test,expect} from '@playwright/test';
import {suggestions} from '../fixtures/works.ts';
import {emptyState} from '../../lib/library/model.ts';

const headers={Origin:'http://localhost:3211'};
const read=async api=>(await api.get('/api/library')).json();
const button=(target,name)=>target.getByRole('button',{name,exact:true});
const collection='/admin/library?view=collection&status=all';
const starter=['movies','tv','anime','games'];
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

test('New owner sees four categories and chooses optional media before the first save',async({page,request})=>{
  const api=page.request,original=await read(api);
  expect(original.state.preferences?.visibleTypes).toEqual(starter);
  expect(original.state.works).toEqual([]);
  await page.goto('/admin/library');
  const welcome=page.getByRole('region',{name:'Start your library'});
  await expect(welcome.getByRole('button',{pressed:true})).toHaveCount(4);
  expect((await read(api)).revision).toBe(original.revision);
  await snapshot(page,'onboarding-pc');
  await page.setViewportSize({width:390,height:844});
  await snapshot(page,'onboarding-phone');
  try {
    await commit(page,button(welcome,'Books'));
    await commit(page,button(welcome,'Reset to defaults'));
    expect((await read(api)).state.preferences.visibleTypes).toEqual(starter);
    await commit(page,button(welcome,'Music'));
    await commit(page,button(welcome,'Games'));
    await page.reload();
    await expect(button(welcome,'Music')).toHaveAttribute('aria-pressed','true');
    await button(welcome,'Add your first title').click();
    const dialog=page.getByRole('dialog');
    await dialog.getByRole('combobox',{name:'Category'}).click();
    await expect(page.getByRole('option')).toHaveText(['Movies','TV shows','Anime','Music']);
    await page.getByRole('option',{name:'Music',exact:true}).click();
    await dialog.getByLabel('Title',{exact:true}).fill('Morning Mist');
    await dialog.getByLabel(/Artist credits/).fill('Blue River');
    await button(dialog,'Continue').click();
    await commit(page,button(dialog,'Save entry'));
    const saved=await read(api);
    expect(saved.state.records[0].visibility).toBe('private');
    expect(saved.state.preferences.visibleTypes).toEqual(['movies','tv','anime','music']);
    expect((await read(request)).state.works).toHaveLength(0);
    expect((await read(request)).state.preferences).toBeUndefined();
  } finally {await write(api,{op:'restore',state:original.state});}
});

test('Customize library works from both pickers, keeps legacy categories and respects private settings',async({page,request})=>{
  const api=page.request,original=await read(api);
  const dialog=page.getByRole('dialog');
  const game=suggestions.find(w=>w.type==='games');
  try {
    await write(api,{op:'restore',state:emptyState()});
    await write(api,{op:'save',work:game,patch:{visibility:'public',status:'backlog'}});
    await page.goto(collection+'&type=games');
    const group=page.getByRole('group',{name:'Choose category'});
    await expect(button(group,'Books')).toBeVisible();
    await expect(button(group,'Music')).toBeVisible();
    await expect(button(group,'Customize library')).toBeVisible({timeout:2500});
    await write(api,{op:'workspace',visibleTypes:['movies','games','books'],sections:['plans','continue'],layout:'journal',accent:'sage'});
    await page.reload();
    const summary=async()=>(await (await api.get('/api/library?steam=summary')).json()).state;
    const before=await summary();
    await button(group,'Customize library').click();
    await expect(dialog.getByLabel('Games',{exact:true})).toBeChecked();
    await snapshot(page,'category-order-pc');
    await dialog.getByLabel('Games',{exact:true}).uncheck();
    await button(dialog,'Move Books up').click();
    await commit(page,button(dialog,'Save categories'));
    await expect(dialog).toHaveCount(0);
    await expect(page).not.toHaveURL(/type=games/);
    await expect(button(group,'Games')).toHaveCount(0);
    await expect(page.locator('.poster-item')).toHaveCount(0);
    await page.goto(collection+'&type=all');
    await expect(page.getByText('No matching titles',{exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:game.title,exact:true})).toHaveCount(0);
    expect((await read(api)).state.preferences).toMatchObject({visibleTypes:['books','movies'],sections:['plans','continue'],layout:'journal',accent:'sage'});
    expect(before.works).toHaveLength(1);
    expect(await summary()).toEqual(before);
    expect((await read(request)).state.works[0].id).toBe(game.id);
    await page.setViewportSize({width:390,height:844});
    await page.reload();
    await page.locator('.phone-category').click();
    await expect(button(dialog,'Games')).toHaveCount(0);
    await button(dialog,'Customize library').click();
    await expect(dialog.getByLabel('Books',{exact:true})).toBeChecked();
    await expect(button(dialog,'Save categories')).toBeInViewport();
    await snapshot(page,'category-order-phone');
    await dialog.getByLabel('Movies',{exact:true}).uncheck();
    await dialog.getByLabel('Books',{exact:true}).uncheck();
    await snapshot(page,'categories-phone');
    await commit(page,button(dialog,'Save categories'));
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('All categories are hidden',{exact:true})).toBeVisible();
    await button(page,'Add title').click();
    await expect(dialog.getByRole('combobox',{name:'Category'})).toHaveCount(0);
    await dialog.getByLabel('Games',{exact:true}).check();
    await commit(page,button(dialog,'Save categories'));
    await expect(page.getByRole('button',{name:game.title,exact:true})).toBeVisible();
    await page.goto('/library?preview=visitor&view=collection');
    await page.locator('.phone-category').click();
    await expect(button(dialog,'Customize library')).toHaveCount(0);
  } finally {await write(api,{op:'restore',state:original.state});}
});

test('A stale customization reloads the other device’s choices before a retry',async({page})=>{
  const api=page.request,original=await read(api);
  const dialog=page.getByRole('dialog');
  try {
    await write(api,{op:'workspace',visibleTypes:['movies'],sections:['plans']});
    await page.goto(collection);
    const trigger=button(page,'Customize library');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await dialog.getByLabel('Music',{exact:true}).check();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(dialog.getByLabel('Music',{exact:true})).not.toBeChecked();
    await button(dialog,'Reset to defaults').click();
    await expect(dialog.getByRole('checkbox',{checked:true})).toHaveCount(4);
    expect((await read(api)).state.preferences.visibleTypes).toEqual(['movies']);
    await page.keyboard.press('Escape');
    await trigger.click();
    await dialog.getByLabel('Games',{exact:true}).check();
    await write(api,{op:'workspace',visibleTypes:['books'],sections:['diary'],accent:'rose'});
    await button(dialog,'Save categories').click();
    await expect(dialog.getByRole('alert')).toContainText(/another device/);
    expect((await read(api)).state.preferences.visibleTypes).toEqual(['books']);
    await button(dialog,'Refresh library').click();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect(dialog.getByLabel('Books',{exact:true})).toBeChecked();
    await expect(dialog.getByLabel('Games',{exact:true})).not.toBeChecked();
    await dialog.getByLabel('Games',{exact:true}).check();
    await commit(page,button(dialog,'Save categories'));
    expect((await read(api)).state.preferences).toMatchObject({visibleTypes:['books','games'],sections:['diary'],accent:'rose'});
  } finally {await write(api,{op:'restore',state:original.state});}
});
