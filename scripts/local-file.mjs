import {closeSync,constants,fstatSync,lstatSync,openSync,readFileSync,readSync} from 'node:fs';

// Validate the opened object. On platforms without O_NOFOLLOW also compare
// the directory entry to the descriptor before reading any data.
export function readLocalText(path,{limit,skipContents=false}={}){
  const fd=openSync(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0)|(constants.O_NONBLOCK??0));
  try{
    const file=fstatSync(fd,{bigint:true});
    if(!file.isFile())throw Error('Expected a regular file.');
    if(!constants.O_NOFOLLOW){
      const entry=lstatSync(path,{bigint:true});
      if(!entry.isFile()||file.dev!==entry.dev||file.ino!==entry.ino)throw Error('File changed or linked.');
    }
    if(skipContents)return '';
    if(limit===undefined)return readFileSync(fd,'utf8');
    // Bound the read itself, even when a file grows after it was opened.
    const data=Buffer.alloc(limit+1);
    let used=0;
    while(used<=limit){
      const count=readSync(fd,data,used,data.length-used,null);
      if(!count)return data.toString('utf8',0,used);
      used+=count;
    }
    throw Error('File exceeds the size limit.');
  }finally{closeSync(fd);}
}
