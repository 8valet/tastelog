import { test, expect, devices } from '@playwright/test';

const start = '/admin/library';
async function signIn(page,baseURL) {
  expect(baseURL).toBe('http://localhost:47431');
  const response=await page.request.post('/api/library/auth',{headers:{Origin:baseURL},
    data:{email:'owner@library.test',password:'library-test-password'}});
  expect(response.ok()).toBe(true);
  const initial=await page.goto(start);
  expect(initial.headers()['cache-control']).toContain('no-store');
  await expect(page.locator('.shelf-fan button')).toHaveCount(5);
}

test('Trial sign-in, reload and sign-out leave unrelated localhost sessions in place',async({page,context,baseURL})=>{
  const other=['sb-localhost-auth-token','sb-tastelog-trial-46671-auth-token'];
  const own='sb-tastelog-trial-47431-auth-token';
  await context.addCookies(other.map(name=>({name,value:'synthetic-marker',url:baseURL})));
  await signIn(page,baseURL);
  await page.reload();
  await expect(page.locator('.shelf-fan button')).toHaveCount(5);
  expect((await context.cookies()).some(cookie=>cookie.name.startsWith(own))).toBe(true);
  const response=await page.request.delete('/api/library/auth',{headers:{Origin:baseURL},data:{}});
  expect(response.ok()).toBe(true);
  await page.reload();
  await expect(page.locator('.login-panel')).toBeVisible();
  const cookies=await context.cookies();
  expect(cookies.some(cookie=>cookie.name.startsWith(own))).toBe(false);
  for(const name of other)expect(cookies.find(cookie=>cookie.name===name)?.value).toBe('synthetic-marker');
});

test('Manifest and icons install the owner workspace and preserve the share route',async({page,baseURL})=>{
  await signIn(page,baseURL);
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await page.request.get(href)).json();
  expect(manifest).toMatchObject({id:start,start_url:start,scope:'/admin/',display:'standalone',
    name:'TasteLog',share_target:{method:'POST',action:'/admin/share'}});
  expect(manifest.shortcuts.map(item=>item.url)).toContain('/admin/library?view=diary');
  await expect(page.locator('meta[name=viewport]')).toHaveAttribute('content',/viewport-fit=cover/);
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content',manifest.theme_color);
  const appleIcon=await page.locator('link[rel=apple-touch-icon]').first().getAttribute('href');
  const icons = manifest.icons.filter(i=>i.type==='image/png');
  expect(icons.some(i=>i.purpose==='maskable' && i.sizes==='512x512')).toBe(true);
  expect(icons.filter(i=>i.purpose!=='maskable').map(i=>i.sizes)).toEqual(expect.arrayContaining(['192x192','512x512']));
  for (const icon of [...icons,{src:appleIcon,sizes:'180x180'}]) {
    const size=await page.evaluate(async src=>{
      const image=new Image();
      image.src=src;
      await image.decode();
      return image.naturalWidth+'x'+image.naturalHeight;
    },icon.src);
    expect(size).toBe(icon.sizes);
  }
  const session=await page.context().newCDPSession(page);
  const result=await session.send('Page.getAppManifest');
  expect(result.errors.filter(e=>e.critical)).toEqual([]);
  expect(await session.send('Page.getInstallabilityErrors')).toMatchObject({installabilityErrors:[]});
});

test('Production registration serves an anonymous offline page only for workspace navigations',async({page,context,baseURL})=>{
  await signIn(page,baseURL);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:12000});
  const worker = await page.evaluate(async()=>{
    const registration=await navigator.serviceWorker.ready;
    return {scope:registration.scope,url:registration.active.scriptURL,caches:await caches.keys()};
  });
  expect(worker.scope).toBe(baseURL+start);
  expect(worker.caches).toEqual([]);
  const script=await page.request.get(worker.url);
  expect(script.headers()['cache-control']).toContain('no-store');
  const live = await page.reload();
  expect(live.fromServiceWorker()).toBe(true);
  await expect(page.locator('.shelf-fan')).toBeVisible();
  const reset = await page.goto(start+'/reset-password');
  expect(reset.fromServiceWorker()).toBe(false);
  const publicView = await page.goto('/library?preview=visitor');
  expect(publicView.fromServiceWorker()).toBe(false);
  await expect(page.locator('.shelf-fan')).toHaveCount(0);
  await context.setOffline(true);
  const fallback=await page.goto(start+'?view=collection');
  expect(fallback.fromServiceWorker()).toBe(true);
  await expect(page.getByRole('heading',{name:'You’re offline'})).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/Winter Orchard|Paper Skies|owner@|transfer:/);
  expect(fallback.headers()['cache-control']).toContain('no-store');
  expect(await page.evaluate(()=>caches.keys())).toEqual([]);
  await context.setOffline(false);
  await page.getByRole('link',{name:'Try again'}).click();
  await expect(page.locator('.shelf-fan')).toBeVisible();
});

test('Install help waits for a user gesture and remains usable without browser prompts',async({page,baseURL})=>{
  await signIn(page,baseURL);
  await page.getByRole('link',{name:/^Settings( · .+)?$/}).click();
  await page.getByText('Install TasteLog',{exact:true}).first().click();
  await expect(page.getByText(/Add to Home Screen/).first()).toBeVisible();
  await page.evaluate(()=>{
    const event=new Event('beforeinstallprompt',{cancelable:true});
    window.installCalls=0;
    event.prompt=async()=>{window.installCalls++;return {outcome:'dismissed'};};
    window.dispatchEvent(event);
  });
  const install=page.getByRole('button',{name:'Install on this device'});
  await expect(install).toBeVisible();
  expect(await page.evaluate(()=>window.installCalls)).toBe(0);
  await install.click();
  expect(await page.evaluate(()=>window.installCalls)).toBe(1);
  await expect(install).toHaveCount(0);
  await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));
  await expect(page.getByText('TasteLog is installed on this device.')).toBeVisible();
});

test('A browser that blocks storage can still browse and use an in-memory rating scale',async({page,baseURL})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    const blocked=()=>{throw new DOMException('Unavailable site storage','SecurityError');};
    Object.defineProperty(window,'localStorage',{get:blocked});
    Object.defineProperty(navigator,'serviceWorker',{get:blocked});
  });
  await signIn(page,baseURL);
  await page.getByRole('link',{name:/^Settings( · .+)?$/}).click();
  await page.getByText('Install TasteLog',{exact:true}).click();
  await expect(page.getByText(/Offline launch is unavailable/)).toBeVisible();
  const scale=page.getByRole('button',{name:'10-point',exact:true});
  await scale.click();
  await expect(scale).toHaveAttribute('aria-pressed','true');
  await page.locator('.phone-dock').getByText('Library',{exact:true}).click();
  await expect(page.locator('.collection-grid .poster-button').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('The first phone response already has the phone shell and real touch swipes only change horizontal picks',async({browser,baseURL})=>{
  const context=await browser.newContext({...devices['iPhone 13'],baseURL,timezoneId:'Asia/Riyadh'});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  try {
    await signIn(page,baseURL);
    const html=await (await page.request.get(start)).text();
    expect(html.includes('class="phone-dock"')).toBe(true);
    await page.locator('.phone-dock').getByText('Library',{exact:true}).tap();
    const grid=page.locator('.collection-grid');
    await expect(grid).toBeVisible();
    expect(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(3);
    await page.setViewportSize({width:320,height:740});
    expect(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(2);
    await page.setViewportSize({width:390,height:844});
    await page.locator('.phone-dock').getByText('Home').tap();
    const session=await context.newCDPSession(page);
    const swipe=async (surface,x,y)=>{
      const box=await surface.boundingBox();
      const point=step=>[{x:box.x+box.width*.5+x*step,y:box.y+box.height*.45+y*step}];
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:point(0)});
      for(const step of [.25,.5,.75,1]) await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:point(step)});
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    const change=async name=>{
      await page.getByRole('link',{name:/^Settings( · .+)?$/}).tap();
      const workspace=page.locator('#workspace');
      await workspace.getByRole('button',{name:new RegExp('^'+name+' ')}).tap();
      await workspace.getByRole('button',{name:'Save workspace'}).tap();
      await expect(page.locator('.az-library')).toHaveAttribute('data-layout',name.toLowerCase());
      await page.locator('.phone-dock').getByText('Home').tap();
    };
    await change('Spotlight');
    const track=page.locator('.focus-track');
    const heading=page.locator('.focus-pick h2');
    const first=await heading.innerText();
    await swipe(track,-102,8);
    await expect(heading).not.toHaveText(first);
    const second=await heading.innerText();
    await swipe(track,7,-52);
    await expect(heading).toHaveText(second);
    await change('Journal');
    await page.reload();
    await expect(page.locator('.week-days')).toBeVisible();
    const date=page.locator('.week-days [aria-pressed=true]');
    const day=await date.getAttribute('aria-label');
    await swipe(page.locator('.week-picker'),105,0);
    await expect(date).not.toHaveAttribute('aria-label',day);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
