import {test, expect} from '@playwright/test';
const origin='http://localhost:3211', route='/api/library/steam/wishlist';
const headers={Origin:origin};
test('Steam preview and apply are private, revision checked, and insert-only',async({request,browser})=>{
  const byId='/api/library/catalog?type=games&steamAppId=';
  expect((await request.get(byId+'60001')).status()).toBe(401);
  expect((await request.get('/api/library?steam=summary')).status()).toBe(401);
  const preview={action:'preview',appIds:[50001,50002]};
  const post=data=>request.post(route,{headers,data});
  expect((await post(preview)).status()).toBe(401);
  expect((await request.post(route,{headers:{Origin:'https://other.test'},data:preview})).status()).toBe(403);
  const anon=await browser.newContext();
  for(const password of ['library-test-password','new-isolated-password']){
    if((await request.post('/api/library/auth',{headers,data:{email:'owner@library.test',password}})).ok()) break;
  }
  expect((await request.post(route,{headers,data:'invalid'})).status()).toBe(415);
  expect((await post({action:'preview',appIds:Array.from({length:26},(_,i)=>i+1)})).status()).toBe(400);
  expect((await post({...preview,appIds:[1,1]})).status()).toBe(400);
  expect((await post({...preview,visibility:'public'})).status()).toBe(400);
  expect((await post({...preview,junk:'x'.repeat(33000)})).status()).toBe(413);
  expect((await request.post('/api/library',{headers,data:{command:{op:'steam-wishlist-add'}}})).status()).toBe(400);
  for(const id of ['0','-1','4294967296','12&q=test','12&steamAppId=3']){
    expect((await request.get(byId+id)).status()).toBe(400);
  }
  const match=await request.get(byId+'60001');
  const response=await post(preview);
  if(process.env.LIBRARY_STEAM_FIXTURES!=='1'){
    expect(await match.json()).toEqual({appId:60001,result:'unconfigured'});
    expect(response.status()).toBe(503);await anon.close();return;
  }
  expect(await match.json()).toMatchObject({appId:60001,result:'matched',work:{id:'igdb:game:50001',providerId:'50001'}});
  expect(await (await request.get(byId+'60002')).json()).toEqual({appId:60002,result:'review',reason:'Multiple catalog matches'});
  expect(await (await request.get(byId+'60003')).json()).toMatchObject({appId:60003,result:'missing'});
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toContain('no-store');
  const {items,revision}=await response.json();
  const check=await post({action:'preview',appIds:[620]});
  expect(await check.json()).toMatchObject({revision,items:[{appId:620,workId:'igdb:game:50001',outcome:'new'}]});
  for(const [appId,status] of [[60004,429],[60005,503]]){
    const failed=await post({action:'preview',appIds:[appId]});
    expect(failed.status()).toBe(status);
    expect(await failed.text()).not.toContain('private fixture error');
    if(status===429) expect(failed.headers()['retry-after']).toBe('83');
  }
  expect((await (await request.get('/api/library')).json()).revision).toBe(revision);
  expect(items.map(i=>i.outcome)).toEqual(['new','new']);
  const apply={action:'apply',requestId:'steam-test',revision,items:items.map(({appId,workId})=>({appId,workId}))};
  expect((await post({...apply,items:[{appId:50001,workId:'igdb:game:8'}]})).status()).toBe(409);
  expect((await post(apply)).status()).toBe(200);
  expect(await (await post(apply)).json()).toMatchObject({revision:revision+1,replayed:true});
  expect((await post({...apply,requestId:'other'})).status()).toBe(409);
  expect((await (await post(preview)).json()).items.map(i=>i.outcome)).toEqual(['tracked','tracked']);
  const owner=await (await request.get('/api/library')).json();
  const summary=await (await request.get('/api/library?steam=summary')).json();
  expect(summary.revision).toBe(owner.revision);
  expect(Object.keys(summary.state).sort()).toEqual(['records','works']);
  expect(summary.state.works.every(w=>w.type==='games'&&!('summary' in w))).toBe(true);
  expect(summary.state.records.every(r=>!('notes' in r)&&!('hours' in r))).toBe(true);
  expect(summary.state.records.find(r=>r.workId===items[0].workId)).toMatchObject({status:'wishlist',hasNotes:false});
  expect(owner.state.records.find(r=>r.workId===items[0].workId)).toMatchObject({status:'wishlist',visibility:'private'});
  expect(await (await anon.request.get(origin+'/api/library')).text()).not.toContain(items[0].workId);
  // The indexed detail route must not reveal an imported private game.
  const detail = await anon.request.get(origin+'/api/library?work='+items[0].workId);
  expect(detail.status()).toBe(404);
  expect(await detail.text()).not.toContain(items[0].workId);
  expect(await detail.text()).not.toContain(items[0].title);
  await anon.close();
});
