import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {initialize,upgrade,ownerId,strangerId} from './fixtures/library-db.mjs';
import {applyCommand,emptyState,publishState,backupSchema,exportBackup} from '../lib/library/model.ts';
import {parseTransfer} from '../lib/library/transfer.ts';

const baseline='202611160005_preserve_preview_order.sql';
function scoped(db,uid,query){
  return db.transaction(async tx=>{
    await tx.exec(uid?'set local role authenticated':'set local role anon');
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[uid]);
    return query(tx);
  });
}
const save=(db,revision,state)=>scoped(db,ownerId,async tx=>
  (await tx.query('select public.library_save($1,$2,$3) as revision',[revision,state,publishState(state)])).rows[0].revision);
const ledger=async db=>(await db.query('select name from fixture_migrations order by name')).rows.map(r=>r.name);
async function verify(db,state,revision){
  const owner=await scoped(db,ownerId,tx=>tx.query('select document,revision from public.library_state'));
  assert.deepEqual(owner.rows,[{document:state,revision}]);
  const guest=await scoped(db,'',tx=>tx.query('select document from public.library_public'));
  assert.deepEqual(guest.rows[0].document,publishState(state));
  const visitor=await scoped(db,'',tx=>tx.query('select public.library_browse_index($1,$2,$3) as page',[ownerId,'public',{status:'all'}]));
  assert.match(JSON.stringify(visitor.rows),/North Gate/);
  assert.doesNotMatch(JSON.stringify([guest.rows,visitor.rows]),/PRIVATE|Removed|Night Train|releaseDate/);
  const other=await scoped(db,strangerId,tx=>tx.query('select * from public.library_state'));
  assert.equal(other.rows.length,0);
  await assert.rejects(scoped(db,'',tx=>tx.query('select * from public.library_state')),/permission denied/);
}

test('Offline recovery restores the pre-upgrade database and replays migrations and a reviewed backup',async()=>{
  // No remote URL, environment credentials or persistent data directories.
  let db=new PGlite();
  try{
    await initialize(db,baseline);
    const original=await ledger(db);
    assert.equal(original.at(-1),baseline);
    const rows=parseTransfer('Name,Year,Watched Date,Review\nNorth Gate,2024,2025-01-01,PRIVATE\nNight Train,2021,,PRIVATE\nRemoved,2022,,','movies');
    let before=applyCommand(emptyState(),{op:'transfer',rows},'batch');
    before=applyCommand(before,{op:'edit',workId:before.works[0].id,patch:{visibility:'public',notes:'PRIVATE'}},'publish');
    before=applyCommand(before,{op:'remove',workId:before.works[2].id,restore:false},'remove');
    assert.equal(await save(db,0,before),1);
    await verify(db,before,1);
    const snapshot=await db.dumpDataDir();
    assert.ok(snapshot.size>0);
    const added=await upgrade(db);
    assert.ok(added.length>0);
    assert.deepEqual(await upgrade(db),[]);
    await verify(db,before,1);
    const after=applyCommand(before,{op:'edit',workId:before.works[0].id,patch:{releaseDate:'2027-08-14'}},'calendar');
    assert.equal(await save(db,1,after),2);
    await assert.rejects(save(db,1,before),/Library changed/);
    await verify(db,after,2);
    const archive=JSON.stringify(exportBackup(after));
    const reviewed=backupSchema.parse(JSON.parse(archive)).state;
    assert.deepEqual(reviewed,after);
    await db.close();
    db=new PGlite({loadDataDir:snapshot});
    assert.deepEqual(await ledger(db),original);
    await verify(db,before,1);
    assert.deepEqual(await upgrade(db),added);
    assert.equal(await save(db,1,reviewed),2);
    await verify(db,after,2);
  }finally{await db.close();}
});
