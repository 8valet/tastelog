import {readdirSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

if(readdirSync('.').some(f=>/^\.env(?:\.|$)/i.test(f)&&f!=='.env.example'))
  throw Error('Use a fresh copy without .env files for the disposable tour.');
if(!existsSync('node_modules')){
  if(!process.env.npm_execpath)throw Error('Run npm run try with Node 24+ and npm.');
  execFileSync(process.execPath,[process.env.npm_execpath,'ci','--include=dev','--no-audit','--no-fund'],{stdio:'inherit',windowsHide:true});
}
process.argv=[process.execPath,'scripts/library-test-server.mjs','--beta-local','--samples'];
await import('./library-test-server.mjs');
