import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {summarize} from '../scripts/beta-report.mjs';

const headings=['Find a title','Edit and log','Check privacy','Bring in a diary','Try a regional date',
  'Recover from a failed connection','Keep a backup'];
const legacy={setup:'Desktop',priority:'No preference',tasks:headings.map((task,i)=>({task,result:i<3?'Easy':'Skipped'}))};
const current={...legacy,format:'tastelog-beta/1',firstSave:'Unsure'};

test('Feedback on polish tasks stays separate from older trial outcomes',()=>{
  const v2={...current,format:'tastelog-beta/2',tasks:[...current.tasks,...['Arrange Home','Personalize a profile','Change artwork','Undo a batch'].map(task=>({task,result:'Easy'}))]};
  const stats=summarize([v2,legacy]);
  assert.equal(stats.coreCompleted,2);
  assert.equal(stats.tasks.at(-1).Easy,1);
  assert.throws(()=>summarize([{...v2,tasks:current.tasks}]));
  assert.throws(()=>summarize([{...v2,privateNote:'not allowed'}]));
});

test('Follow-up prioritizes stops, blocks and help and excludes skipped tasks',()=>{
  const sample=structuredClone(current);
  sample.tasks[0].result='Needed help';
  sample.tasks[1].result='Blocked';
  sample.tasks[3].result='Stop and investigate';
  const {followUp}=summarize([sample,legacy]);
  assert.deepEqual(followUp.map(t=>[t.task,t.attempted]),[[headings[3],1],[headings[1],2],[headings[0],2]]);
});

test('Count each trial once and separate independent completion from assisted completion',()=>{
  const trial=(...results)=>{
    const input=structuredClone(current);
    results.forEach((result,i)=>{input.tasks[i].result=result;});
    return input;
  };
  const result=summarize([legacy,trial('Needed help'),trial('Skipped','Blocked'),
    trial('Blocked','Stop and investigate'),trial('Easy','Unreviewed'),trial('Easy','Easy','Easy','Stop and investigate')]);
  assert.deepEqual(result.coreOutcomes,{unaided:2,assisted:1,blocked:1,incomplete:1,stopped:1});
  assert.equal(result.coreCompleted,3);
  assert.equal(result.stop,true);
});

test('Local feedback summary distinguishes optional skips, partial trials and stop signals',()=>{
  const partial=structuredClone(current);
  partial.tasks[2].result='Unreviewed';
  const summary=summarize([legacy,partial]);
  assert.equal(summary.coreCompleted,1);
  assert.equal(summary.stop,false);
  assert.equal(summary.firstSave['Not recorded'],1);
  assert.equal(summary.tasks[3].Skipped,2);
  partial.tasks[5].result='Stop and investigate';
  assert.ok(summarize([partial]).stop);
});

test('Reject library data, unexpected fields, reordered tasks and unrecognized versions',()=>{
  for(const item of [{format:'media-library',state:{}},{...current,email:'private'},{...current,format:'new'},
    {...current,tasks:[...legacy.tasks].reverse()},{...current,tasks:legacy.tasks.map(t=>({...t,notes:'private'}))},
    {...current,tasks:legacy.tasks.map(t=>({...t,result:'Unreviewed'}))}]){
    assert.throws(()=>summarize([item]));
  }
});

test('CLI reports stop separately and rejects a bad batch without echoing private input',()=>{
  const folder=mkdtempSync(join(tmpdir(),'tastelog-trial-'));
  try{
    const file=join(folder,'sample.json'),other=join(folder,'private-marker.json');
    const run=(...args)=>spawnSync(process.execPath,['scripts/beta-report.mjs',...args],{encoding:'utf8',windowsHide:true});
    const stop=structuredClone(current);
    stop.tasks[2].result='Stop and investigate';
    writeFileSync(file,JSON.stringify(stop));
    assert.equal(run(file).status,2);
    writeFileSync(other,JSON.stringify({...current,setup:'private-marker'}));
    const failed=run(file,other);
    assert.equal(failed.status,1);
    assert.equal(failed.stdout,'');
    assert.doesNotMatch(failed.stderr,/private-marker/);
    writeFileSync(other,'x'.repeat(8193));
    assert.equal(run(other).status,1);
  }finally{rmSync(folder,{recursive:true,force:true});}
});
