import {expect} from '@playwright/test';
import {emptyLibraryTest as test} from '../fixtures/empty-library.mjs';

test('Harbor detail links only preview the title and never log playback',async({page,baseURL})=>{
  const auth=await page.request.post('/api/library/auth',{headers:{Origin:baseURL},
    data:{email:'owner@library.test',password:'library-test-password'}});
  expect(auth.ok()).toBe(true);
  const snapshot=async()=>(await (await page.request.get('/api/library')).json()).revision;
  const before=await snapshot();
  for(const width of [390,1280]){
    await page.setViewportSize({width,height:850});
    await page.goto('/admin/library');
    await page.locator('.az-library[data-library-ready=true]').waitFor();
    await page.getByRole('button',{name:/^Add (your first )?title$/}).first().click();
    const dialog=page.getByRole('dialog');
    await dialog.getByText('Quick Add from a link').click();
    const input=dialog.getByLabel('Catalog link');
    await input.fill('stremio://detail/series/tt1234567/tt9999999:1:4');
    await dialog.getByRole('button',{name:'Preview title'}).click();
    await expect(dialog.getByText(/Unsupported link/)).toBeVisible();
    const scheme=width===390?'harbor':'stremio';
    await input.fill(scheme+'://detail/series/tt1234567/tt1234567:1:4');
    await dialog.getByRole('button',{name:'Preview title'}).click();
    await expect(dialog.getByText(/TV shows · IMDB · tt1234567/)).toBeVisible();
    await page.reload();
    expect(await snapshot()).toBe(before);
  }
});

test('Add-on opens the correct private episode preview and cannot read or modify records',async({page,baseURL})=>{
  const manifest=await page.request.get('/stremio/manifest.json');
  expect(manifest.status()).toBe(200);
  expect(manifest.headers()['access-control-allow-origin']).toBe('*');
  expect((await manifest.json()).id).toBe('app.tastelog.quickadd');
  const path='/stremio/stream/series/tt1234567%3A2%3A4.json';
  const guest=await (await page.request.get(path)).json();
  expect(guest.streams).toHaveLength(1);
  expect(await (await page.request.get('/stremio/stream/movie/mal%3A22.json')).json()).toEqual({streams:[]});
  expect((await page.request.get(path+'?secret=1')).status()).toBe(404);
  expect((await page.request.post(path)).status()).toBe(405);
  const auth=await page.request.post('/api/library/auth',{headers:{Origin:baseURL},
    data:{email:'owner@library.test',password:'library-test-password'}});
  expect(auth.ok()).toBe(true);
  const revision=async()=>(await (await page.request.get('/api/library')).json()).revision;
  const before=await revision();
  expect(await (await page.request.get(path)).json()).toEqual(guest);
  expect(new URL(guest.streams[0].externalUrl).origin).toBe(baseURL);
  await page.goto(guest.streams[0].externalUrl);
  const dialog=page.getByRole('dialog');
  await expect(dialog.getByText(/Season 2 · Episode 4/)).toBeVisible();
  await dialog.getByRole('button',{name:'Add as anime'}).click();
  await expect(dialog.getByText(/Anime · IMDB/)).toBeVisible();
  await page.goto('/admin/library?view=settings&panel=integrations');
  await page.getByText('Optional integrations',{exact:true}).click();
  await page.getByText('Quick Add inside your app',{exact:true}).click();
  await expect(page.getByLabel('Add-on link',{exact:true})).toHaveValue(baseURL+'/stremio/manifest.json');
  expect(await revision()).toBe(before);
});

test('A pasted movie link saves privately once, with no diary log or automatic repeat',async({page,baseURL})=>{
  const auth=await page.request.post('/api/library/auth',{headers:{Origin:baseURL},
    data:{email:'owner@library.test',password:'library-test-password'}});
  expect(auth.ok()).toBe(true);
  await page.goto('/admin/library');
  await page.locator('.az-library[data-library-ready=true]').waitFor();
  await page.getByRole('button',{name:/^Add (your first )?title$/}).first().click();
  const dialog=page.getByRole('dialog');
  const paste=async text=>dialog.locator('input[name="title"],input[type="search"]').first().evaluate((el,text)=>{
    const clipboardData=new DataTransfer();
    clipboardData.setData('text/plain',text);
    // Firefox replaces the supplied DataTransfer on constructed ClipboardEvents.
    // Send only the synthetic payload, never read or overwrite the system clipboard.
    const event=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(event,'clipboardData',{value:clipboardData});
    el.dispatchEvent(event);
  },text);
  await paste('stremio:///detail/movie/tt1234567?token=invalid');
  await expect(dialog.getByText(/Unsupported link/)).toBeVisible();
  await paste('stremio:///detail/movie/tt1234567');
  await expect(dialog.getByText(/Movies · IMDB/)).toBeVisible();
  await dialog.getByLabel('Title',{exact:true}).fill('Signal Hill');
  await dialog.getByRole('button',{name:'Continue',exact:true}).click();
  await dialog.getByRole('button',{name:'Save entry'}).click();
  await expect(dialog).toHaveCount(0);
  const read=async()=>await (await page.request.get('/api/library')).json();
  await expect.poll(async()=> (await read()).state.records.length).toBe(1);
  const saved=await read();
  expect(saved.state.records[0].visibility).toBe('private');
  expect(saved.state.events).toHaveLength(0);
  const url=(await (await page.request.get('/stremio/stream/movie/tt1234567.json')).json()).streams[0].externalUrl;
  await page.goto(url);
  await expect(dialog.getByText('Already in your library')).toBeVisible();
  expect((await read()).revision).toBe(saved.revision);
});

if(process.env.LIBRARY_SCREEN_FIXTURES==='1')test('IMDb catalog matching needs one result in the chosen category and an explicit save',async({page,baseURL})=>{
  const auth=await page.request.post('/api/library/auth',{headers:{Origin:baseURL},
    data:{email:'owner@library.test',password:'library-test-password'}});
  expect(auth.ok()).toBe(true);
  const endpoint='/api/library/catalog?type=';
  expect((await page.request.get(endpoint+'tv&id=tt1234567')).status()).toBe(404);
  expect((await page.request.get(endpoint+'movies&id=tt7654321')).status()).toBe(404);
  const launch=async()=>{
    const response=await page.request.get('/stremio/stream/movie/tt1234567.json');
    await page.goto((await response.json()).streams[0].externalUrl);
  };
  await launch();
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('button',{name:'Find title with TMDB'}).click();
  await expect(dialog.getByRole('heading',{name:'Signal Hill',exact:true})).toBeVisible();
  const state=async()=>(await (await page.request.get('/api/library')).json()).state;
  expect((await state()).records).toHaveLength(0);
  await dialog.getByRole('button',{name:'Save entry'}).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(async()=> (await state()).works[0]?.id).toBe('tmdb:movie:321');
  expect((await state()).works[0].sourceUrl).toBe('https://www.imdb.com/title/tt1234567/');
  await launch();
  await expect(dialog.getByText('Already in your library')).toBeVisible();
});
