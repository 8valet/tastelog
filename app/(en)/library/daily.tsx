import {useEffect,useMemo,useRef,useState} from 'react';
import {dailyShelf} from '../../../lib/library/daily';
import {recommend} from '../../../lib/library/recommend';
import {typeNames,type LibraryState,type Work} from '../../../lib/library/model';
import {Cover} from './cover';
import {Discover} from './discover';

type Props={state:LibraryState;today:string};
export function Daily({state,today,open,categories}:Props & {open:(w:Work)=>void;categories:Work['type'][]}){
  const [expanded,expand]=useState(false);
  const {month,spot,memory,anniversary}=useMemo(()=>dailyShelf(state,today),[state,today]);
  const choices=useMemo(()=>{
    if(!expanded)return [];
    const items:{work:Work;why:string}[]=[];
    function add(work:Work|undefined,why:string){
      if(work&&!items.some(item=>item.work.id===work.id))items.push({work,why});
    }
    add(memory,'On this day · '+anniversary.slice(0,4));
    add(spot,'Daily favorite');
    for(const mode of ['Finish something','Forgotten plans','Tonight']){
      if(items.length>=3)break;
      const pick=recommend(state,categories,mode,0,'',Date.parse(today)).find(p=>!items.some(item=>item.work.id===p.work.id));
      if(pick)add(pick.work,pick.reasons[0]);
    }
    return items;
  },[expanded,state,today,categories,memory,spot,anniversary]);
  return <details className="utility daily" onToggle={e=>expand(e.currentTarget.open)}>
    <summary>Today in your library <span className="muted">{month} {month===1?'entry':'entries'} this month</span></summary>
    {expanded&&<>
      {choices.length?<div className="day-picks">{choices.map(({work,why})=>
        <button key={work.id} onClick={()=>open(work)}><Cover work={work}/><span><small>{why}</small><strong>{work.title}</strong></span></button>
      )}</div>:<p>Mark a favorite or save a plan to get a daily pick. Past diary entries return on their anniversary.</p>}
      <Discover state={state} categories={categories} open={open}/>
    </>}
  </details>;
}

// Render aggregates only, without drawing private artwork or loading remote media.
function paintCard(canvas:HTMLCanvasElement,{counts,total}:ReturnType<typeof dailyShelf>){

  canvas.width=1080;canvas.height=1120;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.fillStyle='#0b0c0d';ctx.fillRect(0,0,1080,1120);
  const label=(text:string,x:number,y:number,font:string,color='#fafafa')=>{
    ctx.fillStyle=color;ctx.font=font;ctx.fillText(text,x,y);
  };
  label('TasteLog    /    MY SHELF',80,108,'bold 32px sans-serif');
  label(total.toLocaleString()+' '+(total===1?'title':'titles'),74,282,'bold 112px sans-serif');
  const peak=Math.max(1,...counts.map(t=>t.count));
  counts.forEach(({type,count},i)=>{
    const y=422+i*94;
    label(typeNames[type],80,y,'34px sans-serif');
    ctx.fillStyle='#262828';ctx.fillRect(426,y-19,428,12);
    ctx.fillStyle='#efefef';ctx.fillRect(426,y-19,428*count/peak,12);
    ctx.textAlign='right';label(String(count),1000,y,'bold 34px sans-serif');ctx.textAlign='left';
  });
  label('A personal library across media',80,1040,'30px sans-serif','#bdbdbd');
}

function Card({data}:{data:ReturnType<typeof dailyShelf>}){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{if(ref.current)paintCard(ref.current,data);},[data]);
  return <>
    <canvas ref={ref} className="taste-proof" role="img" aria-label={data.total+' titles. '+data.counts.map(c=>typeNames[c.type]+' '+c.count).join(', ')}/>
    <button className="secondary" onClick={()=>{
      const canvas=ref.current;
      if(!canvas)return;
      const a=document.createElement('a');
      a.download='tastelog-shelf.png';a.href=canvas.toDataURL('image/png');a.click();
    }}>Download taste card</button>
  </>;
}

export function Timeline({state,today}:Props){
  const [preview,show]=useState(false);
  const data=useMemo(()=>dailyShelf(state,today),[state,today]);
  const max=Math.max(1,...data.years.map(y=>y.entries));
  if(!data.total)return null;
  return <section className="year-lines">
    <h3>Your library through the years</h3>
    {data.years.length?data.years.map(y=><div key={y.year}>
      <strong>{y.year}</strong><span>{y.entries} {y.entries===1?'entry':'entries'} · {y.unique} {y.unique===1?'title':'titles'} · Most logged in {y.top}</span>
      <meter aria-label={y.year+' diary entries'} max={max} value={y.entries}/>
    </div>):<p>Log a dated entry to start your timeline.</p>}
    {data.milestones.length>0&&<details className="utility"><summary>Diary milestones</summary>
      {data.milestones.map(({n,date})=><p key={n}><time dateTime={date}>{date}</time> · {n===1?'First diary entry':n+' entries'}</p>)}
    </details>}
    <details className="utility" onToggle={e=>show(e.currentTarget.open)}><summary>Preview your taste card</summary>
      <p>Only these visible category totals appear on the image. Save it to your device and choose where to share it.</p>
      {preview&&<Card data={data}/>}


    </details>
  </section>;
}
