// Run with node --import=./scripts/typescript-test-register.mjs scripts/roadmap-capacity.mjs
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {applyCommand,emptyState,encodeRestore,exportBackup,publishState} from '../lib/library/model.ts';
import {memories} from '../lib/library/memories.ts';
import {recommend} from '../lib/library/recommend.ts';
import {reviewBackup,restoredLibrary} from '../lib/library/backup.ts';

const data=emptyState(),stamp='2026-02-10T10:00:00.000Z';
for(let i=0;i<5000;i++){
  const id='manual:'+i;
  data.works.push({id,type:'movies',title:'The October collection '+i,year:1990+i%35,sourceUrl:'',poster:'',genres:['Drama','Comedy'],episodes:null,seasons:null,summary:'An ordinary walk in a quiet neighborhood. '.repeat(6),provider:'manual',providerId:''});
  data.records.push({workId:id,status:i%2?'backlog':'completed',visibility:i%10?'private':'public',rating:i%2?null:4,notes:'Notes for title '+i,liked:false,tags:['cozy'],duration:25,episodes:0,season:1,hours:null,platform:'',favorite:null,addedAt:stamp,updatedAt:stamp,deletedAt:null});
}
for(let i=0;i<20000;i++){
  data.events.push({id:'event:'+i,workId:'manual:'+((2*i)%5000),date:'2026-02-'+String(1+i%28).padStart(2,'0'),kind:'watch',episodeFrom:null,episodeTo:null,season:1,review:'Entry '+i+' · A thoughtful evening and a quiet ending.',spoiler:false,rating:3.5,visibility:'private',createdAt:stamp,updatedAt:stamp,deletedAt:null});
}
for(let i=0;i<1000;i++)data.lists.push({id:'list:'+i,name:'Collection '+i,description:'Monthly list',visibility:'private',workIds:['manual:'+i],ranked:true,updatedAt:stamp,deletedAt:null});
const start=performance.now();
const edited=applyCommand(data,{op:'edit',workId:'manual:0',patch:{liked:true}},'capacity-test');
const published=publishState(edited);
const projected=performance.now();
assert.equal(published.records.length,500);
assert.equal(published.events.length,0);
assert.equal(memories(edited,'2026',['movies']).total,20000);
const calculated=performance.now();
assert.equal(recommend(edited,['movies'],'Relaxing',30,'',Date.parse(stamp)).length,2500);
const ranked=performance.now();
const contents=JSON.stringify(exportBackup(edited));
const restore=await reviewBackup(new Blob([contents]));
const rollback=restoredLibrary(restore,false);
assert.equal(rollback.works.length,5000);
assert.equal(publishState(rollback).works.length,0);
const packed=await encodeRestore(JSON.stringify({requestId:'capacity-restore',revision:1,command:{op:'restore',state:rollback}}));
console.log({exportBytes:Buffer.byteLength(contents),restoreBytes:packed.size,editAndProjectionMs:Math.round(projected-start),recapMs:Math.round(calculated-projected),matchingMs:Math.round(ranked-calculated)});
