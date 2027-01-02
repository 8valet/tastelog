import {localCompose} from './host.mjs';
import {z} from 'zod';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
import {pathToFileURL} from 'node:url';
import {connectionOptions,install,SetupError} from './setup-db.mjs';

function origin(value){
  try{
    const url=new URL(value);
    return value.replace(/\/$/,'')===url.origin&&
      (url.protocol==='https:'||(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)));
  }catch{return false;}
}
function publishable(key){
  if(/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key))return true;
  if(!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key??''))return false;
  try{return JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString()).role==='anon';}
  catch{return false;}
}
export function problems(env,{checkOptional=true}={}){
  const issues=[];
  if(!origin(env.SITE_URL))issues.push('Set SITE_URL to the site origin. Use HTTPS outside localhost.');
  if(!origin(env.NEXT_PUBLIC_SUPABASE_URL))issues.push('Set NEXT_PUBLIC_SUPABASE_URL to the Supabase project origin.');
  if(!publishable(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY))issues.push('Use a Supabase publishable key or legacy anonymous key only.');
  if(!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(env.LIBRARY_OWNER_ID??''))issues.push('Set LIBRARY_OWNER_ID to the confirmed owner UUID.');
  if(!!env.TWITCH_CLIENT_ID!==!!env.TWITCH_CLIENT_SECRET)issues.push('Supply both Twitch settings or leave both empty.');
  if(!checkOptional)return issues;
  for(const field of ['OPEN_LIBRARY_CONTACT','MUSICBRAINZ_CONTACT']){
    const contact=env[field]?.trim();
    if(contact&&!z.email().max(180).safeParse(contact).success)
      issues.push('Set '+field+' to a contact email you agree to share with the service or leave it empty.');
  }
  if(env.TRAKT_CLIENT_ID||env.TRAKT_REDIRECT_URI||env.TRAKT_ENCRYPTION_KEY){
    const callback=env.SITE_URL?.replace(/\/$/,'')+'/api/library/trakt/callback';
    if(!env.TRAKT_CLIENT_ID?.trim()||!/^https:\/\//.test(callback)||env.TRAKT_REDIRECT_URI!==callback||
       !/^[a-f0-9]{64}$/i.test(env.TRAKT_ENCRYPTION_KEY??''))
      issues.push('Trakt needs a client ID, an HTTPS callback at SITE_URL/api/library/trakt/callback and a 64-digit hexadecimal encryption key. Keep the original key for existing connections. See docs/integrations.md.');
  }
  return issues;
}
export function writeConfig(path,env){
  const issues=problems(env);
  if(issues.length)throw new SetupError(issues.join('\n'));
  const fields=['SITE_URL','NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','LIBRARY_OWNER_ID'];
  writeFileSync(path,fields.map(key=>key+'='+env[key]).join('\n')+'\n',{flag:'wx',mode:0o600});
}

async function main(){
  const args=process.argv.slice(2);
  const baseline=args.find(a=>a.startsWith('--baseline='))?.slice(11)??'';
  const action=args[0]??'setup';
  const hosting=action==='host'||action==='host-check';
  if(hosting&&args.length!==1)throw new SetupError('Use npm run self-host or npm run host:check without arguments.');
  const flags=args.slice(1);
  if((action!=='migrate'&&(!['setup','check','host','host-check'].includes(action)||flags.length))||
    flags.some(a=>!/^--baseline=\d{12}_[a-z0-9_]+\.sql$/.test(a)&&a!=='--apply')||
    new Set(flags.map(a=>a.split('=')[0])).size!==flags.length)
    throw new SetupError('Use npm run setup, npm run doctor or npm run db:migrate -- [--baseline=filename] [--apply].');
  const file='.env.local';
  if(!existsSync(file)&&action!=='setup'&&action!=='host')
    throw new SetupError('No .env.local found. Run npm run setup to configure a persistent library. For a disposable demo in a fresh checkout, run npm run try.');
  let env=existsSync(file)?parseEnv(readFileSync(file,'utf8')):{};
  if(env.TASTELOG_SETUP_DB_URL)throw new SetupError('Remove TASTELOG_SETUP_DB_URL from .env.local. Use a temporary shell variable or the hidden prompt.');
  let hidden=false;
  const output=new Writable({write(chunk,encoding,done){if(!hidden)process.stdout.write(chunk);done();}});
  let rl;
  async function ask(label,secret=false){
    if(!process.stdin.isTTY)throw new SetupError('Use an interactive terminal or follow docs/setup.md.');
    rl??=createInterface({input:process.stdin,output,terminal:true,historySize:0});
    process.stdout.write(label+' ');
    hidden=secret;
    try{return (await rl.question('')).trim();}
    finally{hidden=false;if(secret)console.log();}
  }
  try{
    if((action==='setup'||action==='host')&&!existsSync(file)){
      console.log('TasteLog · Private setup\nCreate one confirmed Supabase owner. Disable public and anonymous signups before continuing.');
      env={
        SITE_URL:(await ask('Site origin [http://localhost:3000]'))||'http://localhost:3000',
        NEXT_PUBLIC_SUPABASE_URL:(await ask('Supabase project URL')).replace(/\/$/,''),
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:await ask('Publishable key (hidden)',true),
        LIBRARY_OWNER_ID:await ask('Owner user UUID')
      };
      writeConfig(file,env);
      console.log('Created .env.local. Optional catalog settings are documented in .env.example.');
    }
    const issues=problems(env,{checkOptional:action==='check'||action==='host-check'});
    if(issues.length)throw new SetupError(issues.join('\n'));
    console.log('Local configuration passed. Database connectivity and email delivery are separate checks.');
    if(action==='check'){
      const catalogs=[['Movies and TV',env.TMDB_READ_TOKEN],['Anime and manga',env.MAL_CLIENT_ID],
        ['Games',env.TWITCH_CLIENT_ID],['Books',env.OPEN_LIBRARY_CONTACT],['Music',env.MUSICBRAINZ_CONTACT]]
        .filter(([,value])=>value?.trim()).map(([label])=>label);
      console.log('Manual entry needs no catalog keys.');
      console.log(catalogs.length?'Catalog settings found for '+catalogs.join(', ')+'.':'Optional catalog searches are off.');
      console.log('No connections tested. See docs/integrations.md for optional services.');
      return;
    }
    if(hosting)localCompose(env);
    if(action==='host-check')return;
    const launch=async()=>{
      if(action==='host'&&await ask('Build and start or update the local web container now? Type START to continue.')==='START')localCompose(env,true);
    };
    if((action==='setup'||action==='host')&&(await ask('Review database installation now? [y/N]')).toLowerCase()!=='y'){
      console.log('Run npm run db:migrate when ready. Existing manual installs should follow docs/setup.md.');
      return;
    }
    const raw=process.env.TASTELOG_SETUP_DB_URL||await ask('Supabase PostgreSQL URI, direct or session pooler (hidden)',true);
    const {default:pg}=await import('pg');
    const db=new pg.Client(connectionOptions(raw));
    try{
      await db.connect();
      const opts={owner:env.LIBRARY_OWNER_ID,baseline};
      const plan=await install(db,opts);
      if(plan.adopted)console.log('Existing migrations to record from the supplied baseline',plan.adopted);
      for(const name of plan.pending)console.log('Pending',name);
      if(plan.fresh)console.log('A fresh install will allowlist the configured owner.');
      if(!plan.pending.length&&!plan.adopted){console.log('Database is up to date.');await launch();return;}
      if(!args.includes('--apply')&&(action==='migrate'||await ask('After verifying the target and backup, type APPLY to continue.')!=='APPLY')){
        console.log('Preview only. No changes applied. '+(action==='migrate'?
          'Repeat with --apply after reviewing your backup.':'Rerun the guided setup when ready to confirm the changes.'));
        return;
      }
      const applied=await install(db,{...opts,apply:true});
      console.log('Database ready. Applied',applied.pending.length,'migration(s).');
      if(action==='host')await launch();
      else console.log('Run docker compose --env-file .env.local up --build -d or npm run dev.');
    }finally{await db.end();}
  }finally{rl?.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  main().catch(error=>{
    console.error(error instanceof SetupError?error.message:'Setup could not finish. Check your project, connection, certificates and permissions. Recheck migration status before retrying.');
    process.exitCode=1;
  });
}
