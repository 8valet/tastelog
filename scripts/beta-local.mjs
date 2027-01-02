// A disposable local trial only. No beta routes or authentication shortcuts in the application.
import {createServer} from 'node:http';
import {readFileSync,readdirSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

const address='127.0.0.1';
const web=Number(process.env.TASTELOG_TRIAL_PORT ?? '46671');
if(!Number.isInteger(web)||web<1024||web>65533) throw new Error('Choose a trial port between 1024 and 65533.');
const database=web+1, guide=web+2;
const origin='http://localhost:'+web;
const next=resolve('node_modules/next/dist/bin/next');
const listen=async(server,port)=>{
  server.listen(port,address);
  await once(server,'listening');
};

export async function startBeta({server,db,ownerId,samples=false}){
  let child,closing=false;
  const review=createServer((req,res)=>{
    if(req.headers.host!==address+':'+guide||req.method!=='GET'||req.url!=='/'){
      res.writeHead(404);res.end();return;
    }
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'});
    res.end(readFileSync('docs/local-beta.html','utf8')
      .replaceAll('http://localhost:46671',origin)
      .replaceAll('http://127.0.0.1:46673','http://'+address+':'+guide));
  });
  async function close(){
    if(closing)return;
    closing=true;
    child?.kill();
    for(const service of [review,server]){
      service.close();service.closeAllConnections();
    }
    await db.close();
  }
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>void close());
  try{
    if(readdirSync('.').some(f=>/^\.env(?:\.|$)/i.test(f)&&f!=='.env.example')){
      throw new Error('Use a fresh copy without any .env files. Keep existing installations separate.');
    }
    if(samples){
      await import('./typescript-test-register.mjs');
      const {seedTrial}=await import('../tests/fixtures/trial-samples.mjs');
      await seedTrial(db);
    }
    await listen(server,database);
    const check=createServer();
    await listen(check,web);
    check.close();
    const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>
      /^(PATH|SYSTEMROOT|WINDIR|USERPROFILE|HOME|APPDATA|LOCALAPPDATA|TEMP|TMP|TMPDIR|LANG|LC_ALL|COMSPEC|PATHEXT)$/i.test(key)));
    Object.assign(env,{
      NEXT_TELEMETRY_DISABLED:'1',NODE_ENV:'production',LIBRARY_TEST_DIST_DIR:'.next-library-tests',
      TASTELOG_LOCAL_TRIAL:'1',SITE_URL:origin,NEXT_PUBLIC_LIBRARY_NAME:'TasteLog',LIBRARY_OWNER_ID:ownerId,
      NEXT_PUBLIC_SUPABASE_URL:'http://localhost:'+database,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'isolated-test-anon-key',
      NODE_OPTIONS:'--dns-result-order=ipv4first',
    });
    const launch=(...args)=>spawn(process.execPath,[next,...args],{env,stdio:'inherit',windowsHide:true});
    console.log('Building a disposable trial. Use fictional records only.');
    child=launch('build');
    const [code]=await once(child,'exit');
    if(closing)return;
    if(code!==0)throw new Error('Beta build failed.');
    child=launch('start','-H',address,'-p',String(web));
    const done=once(child,'exit');
    for(let i=0;i<90;i++){
      if(closing)return;
      if(child.exitCode!==null)throw new Error('The local trial stopped before startup.');
      const ready=await fetch(origin+'/api/health',{signal:AbortSignal.timeout(1200)}).catch(()=>null);
      if(ready?.ok)break;
      if(i===89)throw new Error('The local health check did not pass.');
      await wait(500);
    }
    if(samples){
      console.log('Open '+origin+'/admin/library?view=collection&status=all for the populated trial.');
      console.log('Sign in with owner@library.test and library-test-password. Press Ctrl+C to discard the trial database.');
    }else{
      await listen(review,guide);
      console.log('Open http://'+address+':'+guide+'/ for tasks and the local sign-in. Press Ctrl+C to discard the trial database.');
    }
    const [exit]=await done;
    if(!closing&&exit!==0)throw new Error('The trial stopped unexpectedly.');
  }finally{await close();}
}
