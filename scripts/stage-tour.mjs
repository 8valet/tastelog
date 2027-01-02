// Export an allowlist of static assets only. Never start the application, read
// local credentials, or copy a beta server into the distributable directory.
import {createServer} from 'node:http';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join,extname} from 'node:path';
import {sensitiveContent} from './release-policy.mjs';

const files=new Map();
for(const name of ['demo.html','demo.webm','screenshots/tour.png','screenshots/tour-phone.png','screenshots/title.png','screenshots/roulette.png']){
  files.set(name,readFileSync('docs/'+name));
}
let home=readFileSync('docs/index.html','utf8');
for(const source of ['phone-app.md','guided-install.md','private-beta.md','../LICENSE','../CONTRIBUTING.md','../SECURITY.md']){
  const name=source.split('/').at(-1).toLowerCase().replace(/\.md$/,'')+'.html';
  const guide=readFileSync('docs/'+source,'utf8').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const title=guide.split('\n')[0].replace(/^# /,'');
  files.set(name,Buffer.from(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TasteLog · ${title}</title><style>body{font:16px/1.7 system-ui;background:#0a0b0c;color:#efefef;margin:38px auto;width:min(90%,800px)}a{color:white}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}</style>
<main><a href="index.html">← TasteLog</a><pre>${guide}</pre></main></html>`));
  home=home.replaceAll('href="'+source+'"','href="'+name+'"');
}
files.set('index.html',Buffer.from(home));
for(const [name,content] of files){
  if(!name.endsWith('.html'))continue;
  const text=content.toString();
  if(sensitiveContent(text))throw Error('Review static content in '+name);
  for(const [,path] of text.matchAll(/(?:href|src|srcset|poster)="([^"]+)"/g)){
    if(path.startsWith('#')||path==='https://github.com/8valet/tastelog'||files.has(path))continue;
    throw Error('Unexpected static asset in '+name);
  }
}
mkdirSync('work',{recursive:true});
const folder=mkdtempSync('work/tour-');
mkdirSync(join(folder,'screenshots'));
for(const [name,content] of files)writeFileSync(join(folder,name),content,{flag:'wx'});
console.log('Static preview prepared in '+folder+' with '+files.size+' files.');
if(process.argv.includes('--serve')){
  const port=Number(process.env.TASTELOG_TOUR_PORT??47943);
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose a port between 1024 and 65535.');
  const mime={'.html':'text/html; charset=utf-8','.webm':'video/webm','.png':'image/png'};
  createServer((req,res)=>{
    const name=req.url==='/'?'index.html':req.url.slice(1);
    if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)||
       !['GET','HEAD'].includes(req.method)||!files.has(name)){
      res.writeHead(404);res.end();return;
    }
    const data=files.get(name);
    res.writeHead(200,{'Content-Type':mime[extname(name)],'Content-Length':data.length,
      'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});
    res.end(req.method==='HEAD'?undefined:data);
  }).listen(port,'127.0.0.1',()=>console.log('Local tour at http://127.0.0.1:'+port+'/'));
}
