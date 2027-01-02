import {openEditor} from '../fixtures/editor.mjs';
import { test, expect } from '@playwright/test';
import { suggestions } from '../fixtures/works.ts';
import { applyCommand, emptyState } from '../../lib/library/model.ts';
import { types, typeNames } from '../../lib/library/media.ts';

const headers = { Origin: 'http://localhost:3211' };
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
test('phone collection keeps covers, controls and the optional list separate from desktop', async ({page, browser}) => {
  const api = page.request;
  await api.post('/api/library/auth', {headers, data:{ email:'owner@library.test', password:'library-test-password' }});
  const read = async () => (await api.get('/api/library')).json();
  const original = (await read()).state;
  const restore = async state => {
    const result = await api.post('/api/library', { headers, data:{ revision:(await read()).revision,
      requestId:crypto.randomUUID(), command:{ op:'restore', state } } });
    expect(result.ok(), await result.text()).toBeTruthy();
  };
  let state = emptyState();
  const titles = ['Night Line', 'Glass Harbor', 'Pale Firelight', 'Red Shift', 'North Wind', 'Paper Moons', 'Sky Atlas'];
  for (const [i,type] of types.entries()) {
    const work = {...suggestions[0], type, title:titles[i], id:'manual:'+type, poster:'',
      ...(type==='music' && {music:{kind:'album',credits:['Oak Lane']}}),
      ...(type==='books' && {format:'Print', book:{authors:['Mira Gray'],pages:300}})};
    state = applyCommand(state,{op:'save', work, patch:{status:i%2?'active':'completed',visibility:i?'public':'private',rating:i%2?null:4}},'seed'+i);
  }
  state = applyCommand(state,{op:'reading',workId:'manual:books',reading:{position:{unit:'pages',value:40},quotes:[]}},'progress');
  const guest = await browser.newPage({viewport:{width:320,height:740}});
  try {
    await restore(state);
    const revision = (await read()).revision;
    await page.setViewportSize({width:390,height:844});
    await page.goto('/admin/library');
    const dock = page.getByRole('navigation',{name:'Library',exact:true});
    await dock.getByRole('link',{name:'Library',exact:true}).click();
    const covers = page.locator('.collection-grid .poster-button');
    await expect(covers).toHaveCount(types.length);
    expect((await covers.first().boundingBox()).y).toBeLessThan(115);
    await expect(page.getByRole('searchbox')).toHaveCount(0);
    await expect(page.getByRole('group',{name:'Filter by status'})).toHaveCount(0);
    const shot = name => page.screenshot({path:'work/review/mobile-'+name+'.png',style:'nextjs-portal{display:none!important}'});
    await shot('grid');
    const dialog = page.getByRole('dialog');
    for (const [i,type] of types.entries()) {
      await page.locator('.phone-category').click();
      await button(dialog,typeNames[type]).click();
      await expect(covers).toHaveCount(1);
      await expect(covers).toHaveAccessibleName(titles[i]);
      await button(dock,'Add title').click();
      await expect(dialog.getByRole('combobox',{name:'Category'})).toContainText(typeNames[type]);
      await button(dialog,'Close').click();
    }
    await page.locator('.phone-category').click();
    await button(dialog,'Books').click();
    await expect(page.getByText('Page 40 of 300',{exact:true})).toBeVisible();
    await button(page,'Search').click();
    await page.getByRole('searchbox').fill('Gray');
    await page.getByRole('searchbox').press('Enter');
    await expect(page).toHaveURL(/q=Gray/);
    await button(page,'Filters').click();
    await shot('filters');
    await dialog.getByRole('combobox',{name:'Status',exact:true}).click();
    await page.getByRole('option',{name:'Reading',exact:true}).click();
    await button(dialog,'Reading list').click();
    await button(dialog,'Show results').click();
    await expect(page.locator('.collection-row')).toContainText('Mira Gray');
    await page.reload();
    await expect(page.locator('.collection-row')).toBeVisible();
    await page.goto('/admin/library?view=collection&status=all');
    await expect(page.locator('.collection-row')).toHaveCount(types.length);
    await shot('list');
    await page.setViewportSize({width:320,height:740});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await openEditor(page,page.locator('.collection-row').first());
    await expect(button(dialog,'Remove from collection')).toHaveCount(0);
    const rating = await dialog.getByRole('slider',{name:'My current rating'}).boundingBox();
    expect(rating.x + rating.width).toBeLessThanOrEqual(320);
    await dialog.getByRole('button',{name:/^More options/}).click();
    await expect(button(dialog,'Remove from collection')).toBeVisible();
    await button(dialog,'Close').click();
    await dock.getByRole('link',{name:'Diary'}).click();
    await expect(page.getByLabel('Search diary')).toBeHidden();
    await page.getByText('Search and filter',{exact:true}).click();
    await expect(page.getByLabel('Search diary')).toBeVisible();
    await dock.getByRole('link',{name:'Library',exact:true}).click();
    await page.setViewportSize({width:761,height:844});
    await expect(covers).toHaveCount(types.length);
    await expect(page.getByRole('group',{name:'Filter by status'})).toBeVisible();
    await page.setViewportSize({width:390,height:844});
    await expect(page.locator('.collection-row')).toHaveCount(types.length);
    await button(page,'Filters').click();
    await button(dialog,'Cover grid').click();
    await button(dialog,'Show results').click();
    await expect(covers).toHaveCount(types.length);
    expect((await read()).revision).toBe(revision);
    await guest.goto('/library?view=collection');
    await expect(guest.locator('.collection-grid .poster-button')).toHaveCount(types.length-1);
    await expect(guest.getByText('Page 40 of 300')).toHaveCount(0);
    await expect(button(guest,'Add title')).toHaveCount(0);
    await expect(guest.getByRole('link',{name:'Settings'})).toHaveCount(0);
    expect(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await guest.addInitScript(() => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key === 'tastelog.mobile.collection') throw new DOMException('Storage disabled', 'SecurityError');
        return setItem.call(this, key, value);
      };
    });
    await guest.goto('/library?view=collection&viewMode=posters');
    await button(guest,'Filters').click();
    await button(guest,'Reading list').click();
    await button(guest,'Show results').click();
    await expect(guest.locator('.collection-row')).toHaveCount(types.length-1);
    await expect(guest.getByText('Page 40 of 300')).toHaveCount(0);
    await guest.reload();
    await expect(guest.locator('.collection-grid .poster-button')).toHaveCount(types.length-1);
    await page.setViewportSize({width:760,height:900});
    await page.goto('/library?view=collection&preview=visitor');
    await expect(page.locator('.phone-dock')).toBeVisible();
    await expect(button(page,'Add title')).toHaveCount(0);
    await expect(page.getByRole('link',{name:'Exit preview'})).toBeVisible();
    await page.locator('.phone-category').click();
    await button(dialog,'Books').click();
    await expect(page).toHaveURL(/preview=visitor/);
    await expect(covers).toHaveCount(1);
    await page.locator('.phone-category').click();
    await button(dialog,'Books').click();
    await expect(page.getByText('Page 40 of 300')).toHaveCount(0);
  } finally { await guest.close(); await restore(original); }
});
