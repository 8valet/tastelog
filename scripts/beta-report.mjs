import {lstatSync,readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {z} from 'zod';

const headings=['Find a title','Edit and log','Check privacy','Bring in a diary',
  'Try a regional date','Recover from a failed connection','Keep a backup'];
const extended=[...headings,'Arrange Home','Personalize a profile','Change artwork','Undo a batch'];
const launch=[...extended,'Map and undo a collection','Rediscover a title','Check a taste card'];
const outcomes=['Easy','Needed help','Blocked','Skipped','Stop and investigate','Unreviewed'];
const task=z.strictObject({task:z.enum(launch),result:z.enum(outcomes)});
const fields={
  setup:z.enum(['Desktop','Phone','Tablet','Keyboard only','Screen reader']),
  priority:z.enum(['No preference','Simpler navigation','Clearer privacy controls','Faster logging','Import guidance',
    'Calendar reminders','Connection recovery','Backup recovery','Home layout','Profile presentation','Bulk editing']),
  tasks:z.array(task).length(headings.length).refine(rows=>rows.every((row,i)=>row.task===headings[i]))
};
const report=z.union([z.strictObject({...fields,format:z.literal('tastelog-beta/3'),
  firstSave:z.enum(['Unsure','Under 1 minute','1–3 minutes','Over 3 minutes','Could not save']),
  tasks:z.array(task).length(launch.length).refine(rows=>rows.every((row,i)=>row.task===launch[i]))
}),z.strictObject({...fields,format:z.literal('tastelog-beta/2'),
  firstSave:z.enum(['Unsure','Under 1 minute','1–3 minutes','Over 3 minutes','Could not save']),
  tasks:z.array(task).length(extended.length).refine(rows=>rows.every((row,i)=>row.task===extended[i]))
}),z.strictObject({...fields,format:z.literal('tastelog-beta/1'),
  firstSave:z.enum(['Unsure','Under 1 minute','1–3 minutes','Over 3 minutes','Could not save'])}),z.strictObject(fields)]);
const increment=(object,key)=>{object[key]=(object[key]??0)+1;};

export function summarize(inputs){
  if(!inputs.length)throw new Error('No reports');
  const summary={reports:inputs.length,stop:false,coreCompleted:0,setup:{},firstSave:{},priorities:{},
    coreOutcomes:{unaided:0,assisted:0,blocked:0,incomplete:0,stopped:0},
    tasks:(inputs.some(r=>r?.format==='tastelog-beta/3')?launch:extended).map(task=>({task,...Object.fromEntries(outcomes.map(key=>[key,0]))}))};
  for(const input of inputs){
    const item=report.parse(input);
    if(item.tasks.every(row=>row.result==='Unreviewed'))throw new Error('Empty report');
    increment(summary.setup,item.setup);
    increment(summary.firstSave,item.firstSave??'Not recorded');
    increment(summary.priorities,item.priority);
    const core=item.tasks.slice(0,3).map(row=>row.result);
    if(core.includes('Stop and investigate')) summary.coreOutcomes.stopped++;
    else if(core.includes('Blocked')) summary.coreOutcomes.blocked++;
    else if(core.some(result=>result==='Skipped'||result==='Unreviewed')) summary.coreOutcomes.incomplete++;
    else {
      summary.coreCompleted++;
      if(core.includes('Needed help')) summary.coreOutcomes.assisted++;
      else summary.coreOutcomes.unaided++;
    }
    item.tasks.forEach(({result},i)=>{
      if(result==='Stop and investigate')summary.stop=true;
      increment(summary.tasks[i],result);
    });
  }
  // Count difficulty only among attempted tasks. An older form never
  // contributes a failure to a task it didn't offer.
  summary.followUp=summary.tasks.map(row=>({
    task:row.task,stopped:row['Stop and investigate'],blocked:row.Blocked,assisted:row['Needed help'],
    attempted:row.Easy+row['Needed help']+row.Blocked+row['Stop and investigate']
  })).filter(row=>row.stopped||row.blocked||row.assisted)
    .sort((a,b)=>b.stopped-a.stopped||b.blocked-a.blocked||b.assisted-a.assisted);
  return summary;
}

export function readReview(path){
  const meta=lstatSync(path);
  if(!meta.isFile()||meta.size>8192||!path.toLowerCase().endsWith('.json'))throw new Error('Invalid review file');
  return JSON.parse(readFileSync(path,'utf8'));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const paths=process.argv.slice(2);
  if(!paths.length){
    console.log('Pass one downloaded JSON review per trial. Example: npm run beta:report -- work/reviews/first.json');
    process.exitCode=1;
  }else{
    try{
      const summary=summarize(paths.map(readReview));
      if(summary.stop){
        console.error('PAUSE TESTING. Review every stop signal privately before another trial.');
        process.exitCode=2;
      }
      console.log(JSON.stringify(summary,null,2));
    }catch{
      console.error('Invalid or unreadable review. Use only the small JSON reviews downloaded from the walkthrough. No aggregate produced.');
      process.exitCode=1;
    }
  }
}
