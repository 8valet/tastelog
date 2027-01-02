import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {existsSync,mkdtempSync,readFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {bootstrap,initialize,ownerId,strangerId} from './fixtures/library-db.mjs';
import {connectionOptions,install,migrationFiles} from '../scripts/setup-db.mjs';
import {hostPort} from '../scripts/host.mjs';
import {problems,writeConfig} from '../scripts/setup.mjs';

const env={SITE_URL:'http://localhost:3000',NEXT_PUBLIC_SUPABASE_URL:'https://example.test',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_abcdefghijklmnop',LIBRARY_OWNER_ID:ownerId};
test('Doctor explains the next step and checks optional settings without exposing values',()=>{
  const dir=mkdtempSync(join(tmpdir(),'tastelog-doctor-')),file=join(dir,'.env.local');
  const cli=(...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/setup.mjs',import.meta.url)),...args],
    {cwd:dir,windowsHide:true,encoding:'utf8'});
  try{
    assert.match(cli('check').stderr,/npm run setup/);
    assert.match(cli('setup','--apply').stderr,/db:migrate/);
    assert.match(cli('migrate','--baseline=').stderr,/db:migrate/);
    writeConfig(file,env);
    const clean=cli('check');
    assert.equal(clean.status,0);
    assert.match(clean.stdout,/Manual entry/);
    assert.doesNotMatch(clean.stdout,/sb_publishable|example\.test/);
  }finally{if(existsSync(file))unlinkSync(file);rmdirSync(dir);}
});
test('Doctor detects unusable book, music and Trakt settings locally',()=>{
  for(const name of ['OPEN_LIBRARY_CONTACT','MUSICBRAINZ_CONTACT']){
    const issues=problems({...env,[name]:'invalid-contact'});
    assert.match(issues.join(' '),new RegExp(name));
    assert.doesNotMatch(issues.join(' '),/invalid-contact/);
  }
  const trakt={...env,SITE_URL:'https://library.example',TRAKT_CLIENT_ID:'synthetic',
    TRAKT_REDIRECT_URI:'https://library.example/api/library/trakt/callback',TRAKT_ENCRYPTION_KEY:'f'.repeat(64)};
  assert.deepEqual(problems({...trakt,OPEN_LIBRARY_CONTACT:'test@example.org'}),[]);
  for(const change of [{TRAKT_ENCRYPTION_KEY:'short'},{TRAKT_CLIENT_ID:''},{SITE_URL:env.SITE_URL},
    {TRAKT_REDIRECT_URI:'https://other.example/api/library/trakt/callback'},{TRAKT_REDIRECT_URI:'https://library.example/wrong'}]){
    assert.match(problems({...trakt,...change}).join(' '),/Trakt/);
  }
});
test('Guided hosting checks loopback origins and ports before starting Compose',()=>{
  assert.equal(hostPort(env),'3000');
  for(const port of ['3020','1023','65536','3000:4000'])assert.throws(()=>hostPort({...env,TASTELOG_PORT:port}));
  assert.equal(hostPort({...env,SITE_URL:'https://example.test',TASTELOG_PORT:'4000'}),'4000');
});
const adapter=db=>({query:(sql,params)=>sql.includes(';')?db.exec(sql):db.query(sql,params)});
test('Setup rejects privileged keys, non-local HTTP and existing configurations',()=>{
  assert.deepEqual(problems(env),[]);
  for(const key of ['sb_secret_not_a_public_key','a.'+Buffer.from('{"role":"service_role"}').toString('base64url')+'.z']){
    assert.ok(problems({...env,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:key}).length);
  }
  assert.ok(problems({...env,SITE_URL:'http://example.test'}).length);
  const fixture=new URL('postgresql://example.test/test');
  fixture.username='tester';
  fixture.password='synthetic';
  assert.throws(()=>connectionOptions(fixture.href+'?sslmode=disable'));
  assert.equal(connectionOptions(fixture.href).ssl.rejectUnauthorized,true);
  const dir=mkdtempSync(join(tmpdir(),'tastelog-test-')),file=join(dir,'example');
  try{
    writeConfig(file,{...env,TASTELOG_SETUP_DB_URL:'EXCLUDED'});
    assert.doesNotMatch(readFileSync(file,'utf8'),/EXCLUDED/);
    assert.throws(()=>writeConfig(file,env),/EEXIST/);
  }finally{unlinkSync(file);rmdirSync(dir);}
});

test('Managed installation previews, rolls back atomically, validates owner and detects drift',async()=>{
  const db=new PGlite();
  const client=adapter(db),opts={owner:ownerId};
  try{
    await db.exec(bootstrap);
    await db.query('insert into auth.users(id) values ($1),($2)',[ownerId,strangerId]);
    const files=await migrationFiles();
    assert.ok(files.length>=11);
    assert.equal((await install(client,opts)).pending.length,files.length);
    await assert.rejects(install(client,{...opts,apply:true,files:[files[0],{...files[1],sql:'select 1/0'}]}),/division by zero/);
    assert.equal((await db.query("select to_regclass('public.library_owners') as result")).rows[0].result,null);
    const result=await install(client,{...opts,apply:true});
    assert.equal(result.pending.length,files.length);
    assert.deepEqual((await install(client,{...opts,apply:true})).pending,[]);
    assert.equal((await db.query('select * from public.library_state')).rows.length,0);
    await assert.rejects(install(client,{owner:strangerId,apply:true}),/allowlist/);
    await assert.rejects(install(client,{...opts,files:[{...files[0],digest:'different'}]}),/changed/);
    const denied=db.transaction(async tx=>{await tx.exec('set local role anon');await tx.query('select * from tastelog_setup.migrations');});
    await assert.rejects(denied,/permission denied/);
  }finally{await db.close();}
});

test('Manual installations require an explicit baseline before adopting the ledger',async()=>{
  const db=new PGlite(),client=adapter(db);
  const baseline='202611160005_preserve_preview_order.sql';
  try{
    await initialize(db,baseline);
    await assert.rejects(install(client,{owner:ownerId,apply:true}),/manual installation/);
    const plan=await install(client,{owner:ownerId,baseline,apply:true});
    assert.equal(plan.adopted,8);
    assert.ok(plan.pending.length>=3);
    assert.deepEqual((await install(client,{owner:ownerId})).pending,[]);
  }finally{await db.close();}
});
