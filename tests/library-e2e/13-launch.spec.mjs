import {expect} from '@playwright/test';
import {emptyLibraryTest as test} from '../fixtures/empty-library.mjs';

test('Welcome → mapped migration → private timeline → undo on reload',async({page,baseURL})=>{
  const auth=await page.request.post('/api/library/auth',{headers:{Origin:baseURL},
    data:{email:'owner@library.test',password:'library-test-password'}});
  expect(auth.ok()).toBe(true);
  const fits=async()=>expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.setViewportSize({width:320,height:750});
  await page.goto('/admin/library');
  await page.locator('.az-library[data-library-ready=true]').waitFor();
  await fits();
  await page.getByText('Import a collection',{exact:true}).click();
  await page.getByLabel('Preview CSV').setInputFiles({name:'queue.csv',mimeType:'text/csv',
    buffer:Buffer.from(['Film,Stars,Day',...Array.from({length:36},(_,i)=>'Platform '+i+',8,2020-01-03')].join('\n'))});
  await page.getByLabel('Title column').selectOption('0');
  await page.getByLabel('Rating column').selectOption('1');
  await page.getByLabel('Date column').selectOption('2');
  await page.getByLabel('Score scale').selectOption('10');
  await fits();
  await button('Preview mapped rows').click();
  await button('Select all ready').click();
  await button('Next rows').click();
  await expect(page.getByRole('checkbox',{name:/Platform 35.*4\/5/})).toBeChecked();
  await button('Import 36 privately').click();
  await expect(page.getByText(/Last import · 36 titles · 36 diary/)).toBeVisible();
  await fits();
  const visitor=await (await page.request.get('/api/library?preview=visitor')).json();
  expect(visitor.state.records).toHaveLength(0);
  expect(visitor.state.events).toHaveLength(0);
  await page.goto('/admin/library');
  await page.locator('.az-library[data-library-ready=true]').waitFor();
  await page.getByText(/Today in your library/).click();
  await expect(page.getByText('Match my mood and time')).toBeVisible();
  await page.goto('/admin/library?view=insights');
  await page.locator('.az-library[data-library-ready=true]').waitFor();
  await page.getByText('Preview your taste card').click();
  await expect(page.getByText(/36 entries · 36 titles/)).toBeVisible();
  await fits();
  const download=page.waitForEvent('download');
  await button('Download taste card').click();
  expect((await download).suggestedFilename()).toBe('tastelog-shelf.png');
  await page.setViewportSize({width:1280,height:840});
  await page.goto('/admin/library?view=settings&panel=data');
  await button('Undo import').click();
  await expect(page.getByText('Import undone.',{exact:true})).toBeVisible();
  expect((await (await page.request.get('/api/library')).json()).state.records).toHaveLength(0);
  await page.getByText('Import titles from CSV or MyAnimeList XML',{exact:true}).click();
  await page.getByLabel('Preview CSV').setInputFiles({name:'books.csv',mimeType:'text/csv',
    buffer:Buffer.from('Title,Author,Exclusive Shelf,ISBN13,Number of Pages,Publisher\nClouds,Lara Sample,read,9780306406157,220,Fog Press')});
  await page.getByRole('checkbox',{name:/Clouds.*9780306406157.*Fog Press.*220 pages/}).check();
  await button('Import 1 privately').click();
  await expect(page.getByText(/Last import · 1 titles?/)).toBeVisible();
  expect((await (await page.request.get('/api/library')).json()).state.works[0].book)
    .toMatchObject({pages:220,publisher:'Fog Press',isbn:'9780306406157'});
});
