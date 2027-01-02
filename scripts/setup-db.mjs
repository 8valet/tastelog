import {createHash} from 'node:crypto';
import {readdir,readFile} from 'node:fs/promises';

export class SetupError extends Error {}

export async function migrationFiles(){
  const root=new URL('../supabase/migrations/',import.meta.url);
  const names=(await readdir(root)).filter(name=>name.endsWith('.sql')).sort();
  if(!names.length||names.some(n=>!/^\d{12}_[a-z0-9_]+\.sql$/.test(n)))
    throw new SetupError('Check the migration directory and file names.');
  return Promise.all(names.map(async name=>{
    const sql=(await readFile(new URL(name,root),'utf8')).replaceAll('\r\n','\n');
    return {name,sql,digest:createHash('sha256').update(sql).digest('hex')};
  }));
}

// The maintenance credential is used only by the CLI. Never load it into Next.
export function connectionOptions(raw){
  const url=new URL(raw);
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if(!['postgres:','postgresql:'].includes(url.protocol)||!url.username||!url.password||
    !url.hostname||url.pathname.length<2||url.hash||url.search)
    throw new SetupError('Use a direct or session pooler PostgreSQL URI without query options.');
  return {host:url.hostname.replace(/^\[|\]$/g,''),port:Number(url.port||5432),
    user:decodeURIComponent(url.username),password:decodeURIComponent(url.password),
    database:decodeURIComponent(url.pathname.slice(1)),ssl:local?false:{rejectUnauthorized:true},
    connectionTimeoutMillis:10000};
}

async function verifyOwner(db,owner){
  const users=await db.query('select id from auth.users where id=$1::uuid',[owner]);
  if(users.rows.length!==1)throw new SetupError('Create the owner in this Supabase project and check its user ID.');
}

export async function install(db,{owner,apply=false,baseline='',files}){
  const migrations=files??await migrationFiles();
  await db.query('begin');
  try{
    await db.query("set local lock_timeout='5s'");
    await db.query("set local statement_timeout='120s'");
    await db.query("select pg_advisory_xact_lock(461799193)");
    await verifyOwner(db,owner);
    const {rows:[catalog]}=await db.query("select to_regclass('public.library_owners') as owners, to_regclass('tastelog_setup.migrations') as ledger");
    if(catalog.owners){
      const owners=await db.query('select id from public.library_owners');
      if(owners.rows.length!==1||owners.rows[0].id.toLowerCase()!==owner.toLowerCase())
        throw new SetupError('Owner allowlist mismatch. No account changes were made.');
    }
    const applied=catalog.ledger?(await db.query('select name,digest from tastelog_setup.migrations order by name')).rows:[];
    if(catalog.ledger&&(!catalog.owners||!applied.length))throw new SetupError('Incomplete migration ledger. Check your backup.');
    if(applied.some((entry,i)=>entry.name!==migrations[i]?.name||entry.digest!==migrations[i]?.digest))
      throw new SetupError('Migration ordering or contents changed. Restore the original migration files before upgrading.');
    const first=migrations.findIndex(m=>m.name===baseline);
    if(baseline&&(!catalog.owners||catalog.ledger||first<0))
      throw new SetupError('A baseline requires an existing manually installed database and the exact last applied filename.');
    if(catalog.owners&&!catalog.ledger&&!baseline)
      throw new SetupError('Existing manual installation. Back up first, verify the applied SQL files and supply --baseline=<last-filename>.');
    const start=baseline?first+1:applied.length;
    const pending=migrations.slice(start).map(m=>m.name);
    if(apply){
      if(!catalog.ledger){
        await db.query('create schema tastelog_setup');
        await db.query('revoke all on schema tastelog_setup from public,anon,authenticated');
        await db.query('create table tastelog_setup.migrations(name text primary key,digest text not null,applied_at timestamptz not null default now())');
      }
      for(const [index,file] of migrations.entries()){
        if(index<applied.length)continue;
        if(index>=start)await db.query(file.sql);
        await db.query('insert into tastelog_setup.migrations(name,digest) values($1,$2)',[file.name,file.digest]);
      }
      if(!catalog.owners)await db.query('insert into public.library_owners(id) values($1::uuid)',[owner]);
      const checks=await db.query("select relname from pg_class where relnamespace='public'::regnamespace and relname in ('library_state','library_owners','library_public') and relrowsecurity");
      if(checks.rows.length!==3)throw new SetupError('Access policy check failed.');
      await db.query('commit');
    }else await db.query('rollback');
    return {pending,adopted:baseline?start:0,fresh:!catalog.owners};
  }catch(err){
    await db.query('rollback').catch(()=>{});
    throw err;
  }
}
