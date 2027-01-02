import {test,expect} from '@playwright/test';
import {emptyState} from '../../lib/library/model.ts';
const headers={Origin:'http://localhost:3211'};
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const read=async api=>(await api.get('/api/library')).json();
async function restore(api,state){
  const {revision}=await read(api);
  const response=await api.post('/api/library',{headers,data:{revision,requestId:crypto.randomUUID(),command:{op:'restore',state}}});
  expect(response.status()).toBe(200);
}

test('Onboarding and saved collections stay stable through delayed writes and indexed reads',async({page})=>{
  const api=page.request;
  expect((await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}})).ok()).toBeTruthy();
  const original=await read(api);
  try {
    const state=emptyState();
    state.preferences={visibleTypes:['movies','tv','anime','games']};
    await restore(api,state);
    await page.setViewportSize({width:1067,height:1104});
    await page.goto('/admin/library');
    await page.locator('[data-library-ready=true]').waitFor();
    await page.route('**/api/library*',async route=>{
      const request=route.request();
      if(request.method()==='POST'||request.url().includes('browse=1'))await new Promise(resolve=>setTimeout(resolve,320));
      await route.continue();
    });
    await page.evaluate(()=>{
      window.framesSeen=[];
      const sample=()=>{
        const q=selector=>document.querySelector(selector);
        const primary=q('.first-shelf .primary');
        const poster=q('.poster-button');
        const frame=[q('.az-library')?.dataset.view,!!q('dialog[open]'),q('.starter-picker [role=status]')?.innerText,
          primary&&getComputedStyle(primary).opacity,primary?.getBoundingClientRect().top,
          q('.toast span')?.textContent,document.body.innerText.includes('Loading titles…'),
          poster?.getBoundingClientRect().top,q('.results-count')?.textContent,scrollY];
        if(JSON.stringify(window.framesSeen.at(-1))!==JSON.stringify(frame))window.framesSeen.push(frame);
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    const welcome=page.locator('.first-shelf');
    const movie=button(welcome,'Movies');
    await movie.click();
    await expect(movie).toHaveAttribute('aria-pressed','false');
    await expect(page.locator('.starter-picker')).toHaveAttribute('aria-busy','false');
    const write=page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/api/library'));
    await button(welcome,'TV shows').click();
    await write;
    await button(welcome,'Books').click();
    await button(welcome,'Music').click();
    await expect(page.locator('.starter-picker')).toHaveAttribute('aria-busy','false');
    expect((await read(api)).state.preferences.visibleTypes).toEqual(['anime','games','books','music']);
    const picking=await page.evaluate(()=>window.framesSeen.slice());
    await button(welcome,'Add your first title').click();
    const dialog=page.getByRole('dialog');
    await dialog.getByRole('combobox',{name:'Category'}).click();
    await page.getByRole('option',{name:'Games',exact:true}).click();
    await dialog.getByLabel('Title',{exact:true}).fill('Lantern Quest');
    const indexed=page.waitForResponse(r=>r.url().includes('browse=1'));
    await button(dialog,'Save privately for later').click();
    await indexed;
    await expect(page.locator('.poster-button').first()).toContainText('Lantern Quest');
    const frames=await page.evaluate(()=>window.framesSeen.slice());
    expect(new Set(picking.map(frame=>frame[4])).size).toBe(1);
    expect(frames.filter(frame=>frame[0]==='overview').every(frame=>frame[3]==='1')).toBe(true);
    expect(picking.some(frame=>frame[5]||frame[2]?.includes('Saving'))).toBe(false);
    expect(frames.some(frame=>frame[0]==='overview'&&frame[2]==null)).toBe(false);
    expect(frames.some(frame=>frame[6])).toBe(false);
    const collection=frames.filter(frame=>frame[0]==='collection'&&!frame[1]);
    expect(collection.length).toBeGreaterThan(0);
    expect(collection.every(frame=>frame[7]!=null&&frame[8]==='1 title')).toBe(true);
    await expect(button(page,'Undo')).toBeVisible();
    const title=page.locator('.poster-button').first();
    const target=await title.elementHandle();
    const edit=page.waitForResponse(r=>r.url().includes('browse=1'));
    await title.hover();
    await button(page,'Actions for Lantern Quest').click();
    await button(page,'Quick edit').click();
    await button(page.getByRole('dialog'),'Save changes').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await edit;
    await expect(title).toContainText('Lantern Quest');
    expect(await page.evaluate(()=>window.framesSeen.some(frame=>frame[6]))).toBe(false);
    expect(await target.evaluate(el=>el.isConnected)).toBe(true);
    await target.dispose();
    await button(page.getByRole('group',{name:'Choose category'}),'Anime').click();
    await expect(page).toHaveURL(/type=anime/);
    await expect(title).toHaveCount(0);
    await button(page.getByRole('group',{name:'Choose category'}),'Games').click();
    await expect(title).toContainText('Lantern Quest');
  }finally{await restore(api,original.state);}
});

test('Phone starter selections roll back after a failed write and can be retried',async({page})=>{
  const api=page.request;
  expect((await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}})).ok()).toBeTruthy();
  const original=await read(api);
  try{
    await restore(api,{...emptyState(),preferences:{visibleTypes:['movies','tv','games']}});
    await page.setViewportSize({width:390,height:844});
    await page.goto('/admin/library');
    await page.locator('[data-library-ready=true]').waitFor();
    const picker=page.locator('.starter-picker');
    const action=button(picker,'Movies');
    let failOnce=true;
    await page.route('**/api/library',async route=>{
      if(route.request().method()==='POST'&&failOnce){
        failOnce=false;
        return route.fulfill({status:503,json:{error:'Unable to save categories.'}});
      }
      await route.continue();
    });
    await action.click();
    await expect(page.locator('.save-error').getByRole('alert')).toContainText('Unable to save categories.');
    await expect(action).toHaveAttribute('aria-pressed','true');
    await action.click();
    await expect(action).toHaveAttribute('aria-pressed','false');
    await expect(picker).toHaveAttribute('aria-busy','false');
    await expect(page.locator('.toast')).toHaveCount(0);
    await page.reload();
    await expect(action).toHaveAttribute('aria-pressed','false');
    expect((await read(api)).state.preferences.visibleTypes).toEqual(['tv','games']);
  }finally{await restore(api,original.state);}
});
