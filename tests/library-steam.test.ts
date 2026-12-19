import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand, backupSchema, emptyState, exportBackup, publishState, type Work } from '../lib/library/model.ts';
import { lookupSteam, planWishlist, wishlistInput, type SteamQuery } from '../lib/library/steam.ts';

const game = (id:number):Work => ({type:'games', title:'Orchard '+id, id:'igdb:game:'+id, provider:'igdb',
  providerId:String(id), summary:'', episodes:null, seasons:null, poster:'', year:null, genres:[], sourceUrl:''});
const command = (...works:Work[]) => ({op:'steam-wishlist-add', works});

test('only unambiguous Steam base games qualify for import', async()=>{
  const query:SteamQuery = async (endpoint,body)=>{
    if(endpoint==='external_game_sources') return [{id:72,name:'Steam'}];
    if(endpoint==='external_games'){
      assert.match(body,/external_game_source = 72/);
      return [[1,3],[1,3],[2,3],[2,4],[3,4],[4,5],[5,3]].map(([id,game])=>({uid:String(id),game,external_game_source:id===5?73:72}));
    }
    return [{id:3,game_type:{type:'Main Game'}},{id:4,game_type:{type:'DLC'}},{id:5,game_type:{type:'Main Game'},name:'Demo Test Demo'}];
  };
  const matches=await lookupSteam([1,2,3,4,5],query, row=>game(row.id));
  assert.deepEqual(planWishlist(emptyState(),matches).map(i=>i.outcome),['new','review','skipped','skipped','review']);
  await assert.rejects(lookupSteam([1],async()=>[],row=>game(row.id)));
  await assert.rejects(lookupSteam([1],async()=>{throw Error('offline')},row=>game(row.id)));
});

test('classify local matches, aliases, duplicate IDs and tombstones without mutation',()=>{
  const state=applyCommand(emptyState(),command(game(1),game(2)),'seed');
  state.records[0].status='active';state.records[0].visibility='public';state.records[0].rating=4;
  state.records[1].deletedAt=new Date().toISOString();
  state.works[0].aliases=['Orchard 3'];
  state.works.push({...game(77),id:'manual:steam:4',provider:'manual',providerId:''});
  const original=structuredClone(state);
  const decisions=planWishlist(state,[1,2,3,4,5,5].map((id,i)=>({appId:i+1,work:game(id)})));
  assert.deepEqual(decisions.map(d=>d.outcome),['tracked','skipped','review','review','new','skipped']);
  assert.deepEqual(state,original);
  for(const w of state.works) assert.throws(()=>applyCommand(state,command(w),'readd'));
});

test('wishlist insertion is private, bounded, atomic and compatible with backups',()=>{
  const state=applyCommand(emptyState(),command(game(1),game(2)),'batch');
  assert.deepEqual(state.records.map(r=>[r.status,r.visibility,r.rating,r.notes]),Array(2).fill(['wishlist','private',null,'']));
  assert.equal(state.events.length,0);
  assert.equal(publishState(state).works.length,0);
  assert.deepEqual(backupSchema.parse(exportBackup(state)).state,state);
  assert.equal(applyCommand(state,command(game(1)),'batch'),state);
  for(const works of [[game(3),game(1)],[game(3),game(3)],[],[{...game(8),type:'movies'}],[{...game(8),providerId:'9'}],Array.from({length:26},(_,i)=>game(i+10))])
    assert.throws(()=>applyCommand(state,{op:'steam-wishlist-add',works},'reject'));
  assert.equal(state.works.length,2);
  const full={...emptyState(),works:Array.from({length:5000},(_,i)=>game(i+1))};
  assert.throws(()=>applyCommand(full,command(game(5001)),'overflow'),/capacity/i);
});

test('strict preview and apply envelopes',()=>{
  const preview={action:'preview',appIds:[42]};
  assert.ok(wishlistInput.safeParse(preview).success);
  for(const appIds of [[],[42,42],[-1],[4294967296],[.1],['4'],Array.from({length:26},(_,i)=>i+1)])
    assert.ok(!wishlistInput.safeParse({...preview,appIds}).success);
  assert.ok(!wishlistInput.safeParse({...preview,visibility:'public'}).success);
  const apply={action:'apply',revision:0,requestId:'request',items:[{appId:42,workId:'igdb:game:1'}]};
  assert.ok(wishlistInput.safeParse(apply).success);
  assert.ok(!wishlistInput.safeParse({...apply,items:apply.items.concat(apply.items)}).success);
});
