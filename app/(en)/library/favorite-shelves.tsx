import {useRef,useState,type PointerEvent} from 'react';
import {typeNames,types,type MediaType} from '../../../lib/library/media';
import type {LibraryState,Work} from '../../../lib/library/model';
import {musicLabels} from '../../../lib/library/music';
import {Cover} from './cover';
import type {EditorProps} from './library-settings';

function moved<T>(items:T[],from:number,to:number){
  const next=items.slice();
  next.splice(to,0,...next.splice(from,1));
  return next;
}

type ShelfProps=EditorProps & {openWork:(work:Work)=>void};
type Gesture={from:number;to:number;pointer:number;x:number;y:number;dragging:boolean};

function Shelf({works,type,openWork,busy,save,title}:ShelfProps & {
  works:Work[];type:MediaType;title:(work:Work)=>string;
}){
  const gesture=useRef<Gesture|null>(null);
  const [preview,show]=useState<{from:number;to:number}>();
  const [notice,announce]=useState('');
  const multiple=works.length>1;
  const cancel=()=>{gesture.current=null;show(undefined);};
  const commit=async(from:number,to:number)=>{
    if(busy||from===to||to<0||to>=works.length)return;
    const next=moved(works,from,to);
    const ok=await save({op:'favorites',type,workIds:next.map(w=>w.id)},'Favorite order saved.');
    announce(ok?title(works[from])+' moved to position '+(to+1)+'.':'Order could not be saved.');
  };
  const move=(e:PointerEvent<HTMLOListElement>)=>{
    const g=gesture.current;
    if(!g||g.pointer!==e.pointerId)return;
    if(!g.dragging&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<5)return;
    if(!g.dragging){
      g.dragging=true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-rank]');
    if(target&&e.currentTarget.contains(target))g.to=Number(target.dataset.rank);
    show({from:g.from,to:g.to});
  };
  const order=preview?moved(works,preview.from,preview.to):works;
  return <section className="favorite-shelf" data-type={type}>
    <h4>{typeNames[type]} <span>{works.length}</span></h4>
    <ol aria-label={typeNames[type]+' favorites'} onPointerMove={move} onPointerCancel={cancel}
      onLostPointerCapture={e=>{if(e.target===e.currentTarget)cancel();}}
      onPointerUp={e=>{
        const g=gesture.current;
        if(!g||e.pointerId!==g.pointer)return;
        const hit=document.elementFromPoint(e.clientX,e.clientY);
        cancel();
        if(g.dragging&&hit&&e.currentTarget.contains(hit))void commit(g.from,g.to);
      }} onKeyDown={e=>{if(e.key==='Escape')cancel();}}>
      {order.map((work,i)=><li data-rank={i} key={work.id} data-moving={preview?.to===i}>
        <button type="button" className="favorite-cover" aria-label={title(work)} disabled={busy}
          onClick={()=>openWork(work)} onDragStart={e=>e.preventDefault()}
          onPointerDown={e=>{
            if(!multiple||busy||!e.isPrimary||e.button!==0)return;
            e.currentTarget.setPointerCapture(e.pointerId);
            gesture.current={from:i,to:i,pointer:e.pointerId,x:e.clientX,y:e.clientY,dragging:false};
          }}
          onKeyDown={e=>{
            if(!multiple||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
            e.preventDefault();
            void commit(i,i+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1));
          }}>
          <Cover work={work}/>
          <span className="favorite-rank">{i+1}</span>
          {multiple&&<span className="favorite-grip" aria-hidden="true">⠿</span>}
        </button>
        <span className="favorite-name" dir="auto">{title(work)}</span>
        {multiple&&<div className="favorite-moves">
          <button disabled={busy||i===0} aria-label={'Move '+work.title+' up'} onClick={()=>commit(i,i-1)}>←</button>
          <button disabled={busy||i===order.length-1} aria-label={'Move '+work.title+' down'} onClick={()=>commit(i,i+1)}>→</button>
        </div>}
      </li>)}
    </ol>
    <span role="status" className="sr-only">{notice}</span>
  </section>;
}

export function FavoriteShelves({state,...props}:ShelfProps & {state:LibraryState}){
  const labels=musicLabels(state);
  const works=new Map(state.works.map(w=>[w.id,w]));
  const groups=new Map<MediaType,Work[]>();
  for(const r of state.records.filter(r=>!r.deletedAt&&r.favorite).sort((a,b)=>a.favorite!-b.favorite!)){
    const work=works.get(r.workId);
    if(!work)continue;
    if(!groups.has(work.type))groups.set(work.type,[]);
    groups.get(work.type)!.push(work);
  }
  const visible=(state.preferences?.visibleTypes??types).filter(type=>groups.has(type));
  return <section className="settings-section" id="favorite-order">
    <h3>Favorites and order</h3>
    <p className="muted">Drag covers within each category or use the arrows. Changes save immediately. Add favorites from title details.</p>
    {visible.length?<div className="favorite-shelves">
      {visible.map(type=><Shelf key={type} type={type} works={groups.get(type)!} title={labels.title} {...props}/>)}
    </div>:<p className="section-empty">No favorites selected yet.</p>}
  </section>;
}
