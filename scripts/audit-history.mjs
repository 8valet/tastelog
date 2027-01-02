// Inspect the current release lineage only. Never print matched content.
import {execFileSync} from 'node:child_process';
import {excludedPath,sensitiveContent} from './release-policy.mjs';

const git=(args,input,encoding='utf8')=>execFileSync('git',args,{input,encoding,windowsHide:true,maxBuffer:128*1024*1024});
if(git(['rev-parse','--is-shallow-repository']).trim()!=='false')throw Error('History audit requires a complete checkout.');
const names=new Set(git(['log','--format=','--name-only','--no-renames','-z','HEAD']).split('\0').filter(Boolean));
let alerts=0;
for(const name of names)if(excludedPath(name))alerts++;
if(sensitiveContent(git(['log','--format=%B','HEAD'])))alerts++;
const ids=git(['rev-list','--objects','--no-object-names','HEAD']);
const objects=git(['cat-file','--batch-check'],ids).split('\n').map(r=>r.split(' ')).filter(r=>r[1]==='blob');
for(let i=0;i<objects.length;){
  const group=[];
  let bytes=0;
  while(i<objects.length&&bytes<16*1024*1024){
    const [id,,size]=objects[i++];
    if(Number(size)>32*1024*1024)throw Error('Review large blob separately '+id);
    group.push(id);
    bytes+=Number(size);
  }
  const input=git(['cat-file','--batch'],group.join('\n')+'\n',null);
  let start=0;
  for(const id of group){
    const end=input.indexOf(10,start);
    const [hash,kind,size]=input.toString('ascii',start,end).split(' ');
    if(hash!==id||kind!=='blob'||!Number.isSafeInteger(Number(size)))throw Error('Incomplete Git object scan');
    const data=input.subarray(end+1,end+1+Number(size));
    if(data.length!==Number(size))throw Error('Truncated Git object');
    // Historical tests/setup.test.mjs at 7ed25ae has two synthetic example.test connection strings.
    if(id!=='d1fd1d2b0209c9697ffff6426c8a1dd1fcb1908e'&&sensitiveContent(data.toString('utf8'))){alerts++;console.error('Review historical blob',id);}
    start=end+2+data.length;
  }
}
console.log(objects.length+' historical blobs, '+names.size+' unique paths, '+alerts+' alerts.');
if(alerts)process.exitCode=1;
