import { expect } from '@playwright/test';
import { emptyLibraryTest as test } from '../fixtures/empty-library.mjs';
import { sections } from '../../lib/library/preferences.ts';
import { restoredLibrary } from '../../lib/library/backup.ts';

test.use({timezoneId:'Asia/Riyadh'});
test('A private week crosses a month boundary, survives retries and restores all seven categories',async({page,request,baseURL})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const api=page.request, headers={Origin:baseURL};
  expect((await api.post('/api/library/auth',{headers,data:{email:'owner@library.test',password:'library-test-password'}})).ok()).toBe(true);
  const read=async client=>(await (await client.get('/api/library')).json());
  const write=async (command,revision,requestId=crypto.randomUUID(),status=200)=>{
    const reply=await api.post('/api/library',{headers,data:{command,revision,requestId}});
    expect(reply.status(),await reply.text()).toBe(status);
    return (await reply.json()).revision;
  };
  const types=['movies','tv','anime','games','comics','books','music'];
  const kinds=['watch','episodes','episodes','session','completion','completion','listen'];
  const rows=types.map((type,i)=>({type,title:'Test shelf '+i,year:2020,status:'backlog',
    rating:null,creator:'Sample maker',date:null,review:'',progress:0}));
  let revision=await write({op:'workspace',visibleTypes:types,sections},(await read(api)).revision);
  revision=await write({op:'transfer',rows},revision);
  const {state}=await read(api);
  const dates=['2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03','2027-01-04'];
  for(const [i,day] of dates.entries()){
    const work=state.works[i],kind=kinds[i],id=crypto.randomUUID();
    const command={op:'log',work,updateRating:true,event:{
      workId:work.id,id,date:day,kind,rating:4,review:'Private day '+i,visibility:'private',
      spoiler:false,season:1,episodeFrom:kind==='episodes'?1:null,episodeTo:kind==='episodes'?2:null,
      ...(kind==='session'?{minutes:30}:{})
    }};
    const before=revision;
    revision=await write(command,before,id);
    expect(revision).toBe(before+1);
    expect(await write(command,before,id)).toBe(revision);
    expect((await read(api)).state.events).toHaveLength(i+1);
    expect((await read(request)).state.works).toHaveLength(0);
    if(i===2){
      await page.clock.setFixedTime(new Date('2026-12-31T20:59:00Z'));
      await page.goto('/admin/library');
      await page.locator('.az-library[data-library-ready=true]').waitFor();
      const summary=page.locator('.daily > summary');
      await expect(summary).toContainText('3 entries this month');
      await summary.click();
      await page.clock.setFixedTime(new Date('2026-12-31T21:01:00Z'));
      await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      await expect(summary).toContainText('0 entries this month',{timeout:2500});
      await expect(page.locator('.daily')).toHaveAttribute('open','');
    }
  }
  const backup=await api.get('/api/library/export');
  expect(backup.headers()['cache-control']).toContain('no-store');
  const snapshot=(await backup.json()).state;
  expect(snapshot.events.map(e=>e.date)).toEqual(dates);
  expect(snapshot.records.map(r=>r.episodes)).toEqual([0,2,2,0,0,0,0]);
  const workId=state.works[0].id;
  const stale=revision;
  revision=await write({op:'edit',workId,patch:{visibility:'public'}},revision);
  await write({op:'remove',workId,restore:false},stale,crypto.randomUUID(),409);
  const shared=await read(request);
  expect(shared.state.records).toHaveLength(1);
  expect(JSON.stringify(shared)).not.toContain('Private day');
  revision=await write({op:'edit',workId,patch:{visibility:'private'}},revision);
  expect((await read(request)).state.works).toHaveLength(0);
  expect((await request.get('/api/library?work='+encodeURIComponent(workId))).ok()).toBe(false);
  revision=await write({op:'remove',workId,restore:false},revision);
  await write({op:'restore',state:restoredLibrary(snapshot,false)},revision);
  const restored=(await read(api)).state;
  expect(restored.events).toEqual(snapshot.events);
  expect(restored.records).toEqual(snapshot.records);
  expect((await read(request)).state.works).toHaveLength(0);
  await page.clock.setFixedTime(new Date('2027-01-04T12:00:00Z'));
  await page.goto('/admin/library?view=insights');
  await expect(page.locator('.year-lines>div')).toHaveCount(2);
  await expect(page.locator('.year-lines>div').first()).toContainText('4 entries');
  expect(errors).toEqual([]);
});
