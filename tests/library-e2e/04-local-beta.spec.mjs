import {test,expect} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import axe from 'axe-core';
import {summarize} from '../../scripts/beta-report.mjs';

test('Offline walkthrough exports only structured answers and fictional local fixtures',async({page})=>{
  const requests=[];
  page.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url());});
  await page.goto(pathToFileURL(resolve('docs/local-beta.html')).href);
  await expect(page.getByText('0 of 14 reviewed')).toBeVisible();
  const download=async label=>{
    const done=page.waitForEvent('download');
    await page.getByText(label,{exact:true}).click();
    return readFile(await (await done).path(),'utf8');
  };
  expect(JSON.parse(await download('Regional dates'))[0]).toMatchObject({region:'SA',title:'Winter Orchard'});
  expect((await download('Custom shelf CSV')).split('\n')).toHaveLength(32);
  expect(await download('Film diary CSV')).toContain('Hidden River');
  expect(await download('Anime XML')).toContain('Train Sky');
  const answer=page.getByLabel('Find a title result');
  await answer.selectOption('Stop and investigate');
  await expect(page.getByText(/Pause testing/)).toBeVisible();
  const report=JSON.parse(await download('Download review'));
  expect(Object.keys(report)).toEqual(['format','firstSave','setup','priority','tasks']);
  expect(report.format).toBe('tastelog-beta/3');
  expect(summarize([report]).stop).toBe(true);
  await expect(page.getByLabel('Check privacy result')).toBeDisabled();
  expect(report.tasks[0].result).toBe('Stop and investigate');
  await page.getByRole('button',{name:'Clear answers'}).click();
  await expect(answer).toHaveValue('');
  await expect(page.getByLabel('Check privacy result')).toBeEnabled();
  await expect(page.getByRole('button',{name:'Download review'})).toBeDisabled();
  await expect(page.getByRole('link',{name:/Open test library/})).toHaveCount(0);
  await page.getByLabel('Time to first save').selectOption('Under 1 minute');
  for(const task of ['Find a title','Edit and log','Check privacy']){
    await page.getByLabel(task+' result').selectOption('Easy');
  }
  const ok=JSON.parse(await download('Download review'));
  expect(summarize([ok,report])).toMatchObject({reports:2,coreCompleted:1,stop:true});
  await page.getByRole('button',{name:'Clear answers'}).click();
  await page.getByText('Try it over seven days').click();
  const resume=data=>page.getByLabel('Resume a saved review').setInputFiles({
    name:'trial.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await resume({...report,notes:'unexpected'});
  await expect(page.getByText(/No answers were changed/)).toBeVisible();
  await expect(answer).toHaveValue('');
  await resume(report);
  await expect(answer).toHaveValue('Stop and investigate');
  await expect(page.getByLabel('Check privacy result')).toBeDisabled();
  await expect(page.getByLabel('Resume a saved review')).toBeDisabled();
  await page.getByRole('button',{name:'Clear answers'}).click();
  await resume(ok);
  await expect(page.locator('#days li').first()).toContainText('Reviewed');
  await expect(page.locator('#days a')).toHaveCount(7);
  await page.addScriptTag({content:axe.source});
  const violations=await page.evaluate(async()=>(await window.axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']})).violations.map(v=>v.id));
  expect(violations).toEqual([]);
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  expect(requests).toEqual([]);
});
