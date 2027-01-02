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

test('Profile colors save privately, photos require publication and favorites reorder visually',async({page,request})=>{
  const api=page.request;
  expect((await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}})).ok()).toBeTruthy();
  const original=await read(api);
  try{
    let state=emptyState();
    state.preferences={visibleTypes:['movies','music'],layout:'spotlight'};
    for(const [i,title] of ['Lake','Hill','Cloud','Shore','Wave'].entries()){
      const work={...suggestions[0],id:'manual:art'+i,title,poster:i===0?'https://unavailable.test/art.jpg':'',...(i===4&&{type:'music',music:{kind:'album',credits:['Oak Lane']}})};
      state=applyCommand(state,{op:'save',work,patch:{status:i===0?'active':i>=3?'backlog':'completed',favorite:i<3?i+1:null}},crypto.randomUUID());
    }
    await restore(api,state);
    await page.route('https://unavailable.test/**',route=>route.abort());
    await page.goto('/admin/library');
    await expect(page.locator('.spotlight-poster .missing-cover')).toBeVisible();
    await expect(page.locator('.home-flow > div').first()).toHaveAttribute('data-section','activity');
    const mixed=page.locator('.poster-grid:has([data-media-type=music]):has([data-media-type=movies])');
    for(const width of [1280,390]){
      await page.setViewportSize({width,height:900});
      await expect(mixed).toBeVisible();
      const frame=mixed.locator('.poster-frame[data-media-type=music]');
      const rect=await frame.boundingBox();
      const art=await frame.locator('.missing-cover').boundingBox();
      expect(Math.abs(rect.height-rect.width*1.5)).toBeLessThan(1);
      expect(Math.abs(art.width-art.height)).toBeLessThan(1);
      expect(Math.abs(rect.height+rect.y-art.height-art.y)).toBeLessThan(1);
    }
    await page.goto('/admin/library?view=settings&panel=profile');
    const profile=page.locator('#profile');
    await profile.getByLabel('Display name').fill('Private shelf');
    const file=profile.getByLabel('Upload picture');
    await file.setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
    await expect(profile.getByText(/Choose a readable/)).toBeVisible();
    const png=await page.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
    await file.setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    const avatar=profile.locator('.profile-sample img');
    await expect(avatar).toHaveJSProperty('naturalWidth',240);
    await profile.getByRole('button',{name:'Sky',exact:true}).click();
    await expect(profile.locator('.accent-demo span')).toHaveCSS('color','rgb(143, 202, 255)');
    await profile.getByLabel('Custom accent').fill('#cafeba');
    await expect(profile).toHaveAttribute('data-accent','#cafeba');
    await expect.poll(async()=>(await read(api)).state.preferences.profileAccent).toBe('#cafeba');
    await expect(profile.getByLabel('Display name')).toHaveValue('Private shelf');
    await profile.getByText('Save privately',{exact:true}).click();
    await expect.poll(async()=>(await read(api)).state.preferences.draft?.photo).toMatch(/^data:image\/jpeg/);
    expect(JSON.stringify(await read(request))).not.toContain('data:image');
    await page.reload();
    await expect(avatar).toHaveJSProperty('naturalHeight',240);
    await profile.getByText('Publish profile',{exact:true}).click();
    await expect.poll(async()=>(await read(request)).state.publishedProfile?.photo).toMatch(/^data:image\/jpeg/);
    await profile.getByText('Remove picture',{exact:true}).click();
    await profile.getByText('Save privately',{exact:true}).click();
    await expect.poll(async()=>(await read(api)).state.preferences.draft.photo).toBeUndefined();
    expect((await read(request)).state.publishedProfile.photo).toMatch(/^data:image\/jpeg/);
    await page.goto('/admin/library?view=settings&panel=appearance');
    await page.locator('#workspace').getByLabel('Custom accent').fill('#110022');
    await expect.poll(async()=>(await read(api)).state.preferences.accent).toBe('#110022');
    expect((await read(request)).state.publishedProfile.accent).toBe('#cafeba');
    await page.goto('/admin/library?view=settings&panel=library');
    const covers=page.locator('.favorite-cover');
    await expect(covers).toHaveCount(3);
    const first=()=>covers.first();
    const center=async locator=>{
      const b=await locator.boundingBox();
      return {x:b.x+b.width/2,y:b.y+b.height/2};
    };
    await first().evaluate(el=>el.scrollIntoView({block:'center'}));
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    await touch('touchStart',await center(first()));
    await touch('touchMove',await center(covers.nth(1)));
    await touch('touchEnd');
    await expect(first()).toHaveAttribute('aria-label','Hill');
    await expect(first()).toBeEnabled();
    await page.setViewportSize({width:1280,height:900});
    await first().evaluate(el=>el.scrollIntoView({block:'center'}));
    const a=await center(first()),b=await center(covers.nth(2));
    await page.mouse.move(a.x,a.y);
    await page.mouse.down();
    await page.mouse.move(b.x,b.y,{steps:10});
    await page.mouse.up();
    await expect(covers.last()).toHaveAttribute('aria-label','Hill');
    await expect(first()).toBeEnabled();
    await first().press('ArrowRight');
    await expect(first()).toHaveAttribute('aria-label','Cloud');
    await page.reload();
    await expect(first()).toHaveAttribute('aria-label','Cloud');
  }finally{await restore(api,original.state);}
});
