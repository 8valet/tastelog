import {test,expect} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import axe from 'axe-core';

test('The standalone sample runs offline, works from the keyboard and forgets all edits',async({page})=>{
  const errors=[],network=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url())});
  await page.goto(pathToFileURL('docs/demo.html').href);
  await page.addScriptTag({content:axe.source});
  const button=name=>page.getByRole('button',{name,exact:true});
  const tiles=page.locator('.tile');
  const fits=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const accessible=async()=>expect(await page.evaluate(async()=>(await window.axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']})).violations.map(v=>v.id))).toEqual([]);
  await expect(tiles).toHaveCount(14);
  await expect(page.locator('body')).not.toContainText('undefined');
  for(const width of [1440,768,390,320]){
    await page.setViewportSize({width,height:800});
    await fits();
  }
  await accessible();
  await tiles.first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await accessible();
  await page.keyboard.press('Escape');
  await expect(tiles.first()).toBeFocused();
  const actions=['Log a watch','Next episode','Next episode','Play 30 min','Read chapter','Read 10 pages','Log a listen'];
  for(const [i,label] of actions.entries()){
    await page.locator('nav button').nth(i+1).click();
    await expect(tiles).toHaveCount(2);
    await tiles.first().click();
    await fits();
    await button(label).click();
    await button('Dismiss').click();
  }
  await button('Diary (7)').click();
  await expect(page.locator('#history li')).toHaveCount(7);
  await button('Close').click();
  await button('All').click();
  await page.getByRole('searchbox').fill('Lena Lake');
  await expect(tiles).toHaveCount(1);
  await tiles.first().click();
  await button('Rate 4 out of 5').click();
  await expect(tiles.first()).toContainText('★ 4');
  await button('Undo').click();
  await expect(tiles.first()).not.toContainText('★ 4');
  await button('Favorites').click();
  await button('Clear filters').click();
  await button('Pick for me').click();
  await button('Close').click();
  await button('Reset sample').click();
  await expect(button('Diary (0)')).toBeVisible();
  await button('Undo').click();
  await expect(button('Diary (7)')).toBeVisible();
  await page.reload();
  await expect(button('Diary (0)')).toBeVisible();
  await expect(tiles).toHaveCount(14);
  expect(network).toEqual([]);
  expect(errors).toEqual([]);
});
