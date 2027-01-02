// Only disposable local infrastructure and synthetic credentials. Never read .env.local.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {parseEnv} from 'node:util';
import {gzipSync} from 'node:zlib';
import pg from 'pg';
import {bootstrap,ownerId} from '../tests/fixtures/library-db.mjs';
import {install,migrationFiles} from './setup-db.mjs';

const fixture='tests/fixtures/smoke.env';
const envFile=readFileSync(fixture,'utf8');
const settings=parseEnv(envFile);
const project='tastelog-smoke-'+randomUUID().slice(0,12);
const password=randomUUID();
const env={...process.env,...settings,SMOKE_PASSWORD:password};
for(const key of Object.keys(env)){
  if(/^(PG|COMPOSE_|TMDB_|TRAKT_|MAL_|TWITCH_|MUSICBRAINZ_|OPEN_LIBRARY_|NEXT_PUBLIC_LIBRARY_|TASTELOG_SETUP_)/i.test(key))delete env[key];
}
const docker=(args,live=false)=>execFileSync('docker',args,{windowsHide:true,env,encoding:'utf8',stdio:live?'inherit':'pipe'})?.trim();
const host=(!env.DOCKER_CONTEXT&&env.DOCKER_HOST)||docker(['context','inspect','--format','{{.Endpoints.docker.Host}}']);
assert.match(host,/^(npipe:|unix:)/,'Use a local Docker engine.');
const compose=(...args)=>docker(['compose','--project-name',project,'--env-file',fixture,
  '-f','compose.yaml','-f','tests/fixtures/compose.smoke.yaml',...args],['up','down','build'].includes(args[0]));
const workspace=mkdtempSync(join(tmpdir(),'tastelog-smoke-'));
const script=resolve('scripts/setup.mjs');

async function ownerTest(){
  // Use the configured public port and hostname, distinct from the container's bind address.
  const site=settings.SITE_URL;
  assert.equal(site,'http://localhost:'+settings.TASTELOG_PORT);
  const url=site+'/api/library';
  const options={redirect:'error',signal:AbortSignal.timeout(30000)};
  const auth=await fetch(url+'/auth',{...options,method:'POST',
    headers:{origin:site,'content-type':'application/json'},
    body:JSON.stringify({email:'owner@library.test',password:'smoke-only'})});
  assert.equal(auth.status,200,'Owner sign-in must use the configured site origin.');
  const cookie=auth.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
  assert.ok(cookie,'Owner sign-in should set a session cookie.');
  const state={works:[],records:[],lists:[],events:[],applied:[],preferences:{visibleTypes:['books']}};
  const commands=[{op:'workspace',visibleTypes:['tv'],sections:['continue']},{op:'restore',state}];
  for(const [revision,command] of commands.entries()){
    const payload=JSON.stringify({revision,requestId:randomUUID(),command});
    const compressed=command.op==='restore';
    const send=origin=>fetch(url,{...options,method:'POST',
      headers:{cookie,...(origin&&{origin}),'content-type':compressed?'application/gzip':'application/json'},
      body:compressed?gzipSync(payload):payload});
    for(const bad of [undefined,'http://localhost:3000','https://other.example']){
      assert.equal((await send(bad)).status,403,'Reject missing, internal or foreign origins.');
    }
    const saved=await send(site);
    assert.equal(saved.status,200,'Owner save failed for '+command.op);
    assert.deepEqual(await saved.json(),{owner:true,revision:revision+1});
    const snapshot=await (await fetch(url,{...options,headers:{cookie}})).json();
    assert.deepEqual(snapshot.state.preferences.visibleTypes,compressed?['books']:['tv']);
  }
  console.log('Packaged owner login, JSON write, gzip restore and origin rejection passed with simulated services.');
}

async function databaseTest(){
  const binding=compose('port','postgres','5432');
  assert.match(binding,/^127\.0\.0\.1:\d+$/);
  const uri='postgresql://postgres:'+password+'@'+binding+'/postgres';
  const client=new pg.Client({connectionString:uri});
  await client.connect();
  try{
    await client.query(bootstrap);
    await client.query('insert into auth.users values($1)',[ownerId]);
    writeFileSync(join(workspace,'.env.local'),envFile.replace('http://fixture:4677','http://127.0.0.1:4677'));
    const command=(url,...args)=>execFileSync(process.execPath,[script,...args],{cwd:workspace,encoding:'utf8',
      windowsHide:true,env:{...env,TASTELOG_SETUP_DB_URL:url}});
    const cli=(...args)=>command(uri,...args);
    assert.match(cli('check'),/configuration passed/);
    writeFileSync(join(workspace,'compose.yaml'),readFileSync('compose.yaml'));
    assert.match(cli('host-check'),/Local Compose configuration passed/);
    const files=await migrationFiles();
    const base=files.findIndex(f=>f.name==='202611160005_preserve_preview_order.sql')+1;
    assert.ok(base>0&&base<files.length);
    assert.match(cli('migrate'),/Preview only/);
    assert.equal((await client.query("select to_regclass('public.library_owners') as id")).rows[0].id,null);
    await install(client,{owner:ownerId,files:files.slice(0,base),apply:true});
    const run=(...args)=>compose('exec','-T','postgres',...args);
    run('pg_dump','-U','postgres','-Fc','-f','/tmp/before.dump','postgres');
    assert.match(cli('migrate','--apply'),/Database ready/);
    assert.match(cli('migrate'),/up to date/);
    const count=async db=>Number((await db.query('select count(*) from tastelog_setup.migrations')).rows[0].count);
    assert.equal(await count(client),files.length);
    await client.query('create database restored');
    run('pg_restore','-U','postgres','--exit-on-error','-d','restored','/tmp/before.dump');
    const restored=new pg.Client({connectionString:uri.replace(/\/postgres$/,'/restored')});
    await restored.connect();
    try{
      assert.equal(await count(restored),base);
      assert.deepEqual((await restored.query('select id from public.library_owners')).rows,[{id:ownerId}]);
      await install(restored,{owner:ownerId,apply:true});
      assert.equal(await count(restored),files.length);
    }finally{await restored.end();}
    await client.query('create database fresh');
    const freshUrl=uri.replace(/\/postgres$/,'/fresh');
    const fresh=new pg.Client({connectionString:freshUrl});
    await fresh.connect();
    try{
      // Cluster roles already exist from the first database.
      await fresh.query(bootstrap.replace(/create role (anon|authenticated);/g,''));
      await fresh.query('insert into auth.users values($1)',[ownerId]);
      assert.match(command(freshUrl,'migrate','--apply'),/Database ready/);
      assert.equal(await count(fresh),files.length);
      assert.deepEqual((await fresh.query('select id from public.library_owners')).rows,[{id:ownerId}]);
      assert.match(command(freshUrl,'migrate'),/up to date/);
    }finally{await fresh.end();}
    console.log('PostgreSQL fresh CLI install, upgrade, backup restore and re-upgrade passed.');
  }finally{await client.end();}
}

try{
  compose('config','--quiet');
  compose('up','--wait','--wait-timeout','90','postgres');
  await databaseTest();
  compose('up','--build','--wait','--wait-timeout','180','tastelog');
  const origin='http://127.0.0.1:'+settings.TASTELOG_PORT;
  // Synchronous Docker commands can outlast the web server's keep-alive timeout.
  // Close each probe's connection so the outage check opens a fresh socket.
  const get=path=>fetch(origin+path,{
    headers:{connection:'close'},signal:AbortSignal.timeout(15000),redirect:'error'
  });
  assert.equal(compose('port','tastelog','3000'),'127.0.0.1:'+settings.TASTELOG_PORT);
  const ready=await get('/api/health');
  assert.equal(ready.status,200);
  assert.deepEqual(await ready.json(),{ready:true});
  const login=await get('/admin/library');
  assert.equal(login.status,200);
  assert.match(login.headers.get('cache-control')??'',/no-store/);
  assert.match(await login.text(),/Sign in/);
  await ownerTest();
  assert.equal(compose('exec','-T','tastelog','id','-un'),'node');
  compose('stop','fixture');
  const outage=await get('/api/health');
  assert.equal(outage.status,503);
  assert.deepEqual(await outage.json(),{ready:false});
  console.log('Compose readiness, owner sign-in page, runtime user and simulated outage passed.');
}finally{
  rmSync(workspace,{recursive:true,force:true});
  compose('down','--volumes','--rmi','local');
}
