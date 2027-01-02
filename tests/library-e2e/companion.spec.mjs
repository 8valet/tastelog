import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
test('Standalone popup only reads the active address after submit',async({page})=>{
  await page.route('https://panel.invalid/**',async route=>{
    const file=new URL(route.request().url()).pathname.slice(1);
    if(!['popup.html','links.mjs','popup.mjs'].includes(file))return route.abort();
    await route.fulfill({contentType:file.endsWith('html')?'text/html':'text/javascript',body:await readFile('companion/'+file)});
  });
  await page.addInitScript(()=>{
    window.calls=[];
    window.chrome??={};
    Object.assign(window.chrome,{
      storage:{local:{get:async()=>({}),set:async()=>{}}},
      tabs:{query:async()=>{window.calls.push('read');return [{url:'https://www.themoviedb.org/movie/321'}];},create:async({url})=>window.calls.push(url)}
    });
    window.close=()=>{};
  });
  await page.goto('https://panel.invalid/popup.html');
  expect(await page.evaluate(()=>window.calls)).toEqual([]);
  await page.getByLabel('TasteLog origin').fill('https://shelf.example');
  await page.screenshot({path:'work/review/companion.png',clip:{x:0,y:0,width:328,height:320}});
  await page.getByRole('button').click();
  await expect.poll(()=>page.evaluate(()=>window.calls)).toEqual(['read','https://shelf.example/admin/library?quickAdd=https%3A%2F%2Fwww.themoviedb.org%2Fmovie%2F321']);
});
