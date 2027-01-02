'use client';

import {Cover} from './cover';
import { useState,useRef } from 'react';
import {accentStyle,type PickAccent} from './accent';
import { musicLabels } from '../../../lib/library/music';
import { types, typeNames } from '../../../lib/library/media';
import type { Command, LibraryState, Work, DiaryEvent, LibraryList } from '../../../lib/library/model';
import { accents, defaultAppearance, starterCategories, layouts, sections, sectionNames, type Preferences } from '../../../lib/library/preferences';

export type EditorProps = { save: (command: Command, message?: string) => Promise<boolean>; busy: boolean };

export function Choices<T extends string>({ legend, options, selected, label, update, limit, ordered = true }: {
  legend: string; options: readonly T[]; selected: T[]; label: (id: T) => string;
  update: (next: T[]) => void; limit?: number; ordered?: boolean;
}) {
  const drag=useRef<{pointer:number;start:T[];id:T}|null>(null);
  const [moving,mark]=useState<T>();
  function finish(revert=false){
    if(revert&&drag.current)update(drag.current.start);
    drag.current=null;mark(undefined);
  }
  const move = (index: number, step: number) => {
    const next = [...selected];
    next.splice(index + step, 0, ...next.splice(index, 1));
    update(next);
  };
  return <fieldset className="choice-set" onPointerMove={e=>{
    const g=drag.current;
    if(!g||e.pointerId!==g.pointer)return;
    const row=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-position]');
    if(!row||!e.currentTarget.contains(row))return;
    const to=Number(row.dataset.position),from=selected.indexOf(g.id);
    if(to>=0&&from>=0&&to!==from)move(from,to-from);
  }} onPointerUp={e=>{if(drag.current?.pointer===e.pointerId)finish();}}
    onPointerCancel={()=>finish(true)} onLostPointerCapture={e=>{if(e.target===e.currentTarget)finish(true);}}
    onKeyDown={e=>{if(e.key==='Escape')finish(true);}}>
    <legend>{legend}</legend>
    {(ordered ? [...selected, ...options.filter(id => !selected.includes(id))] : options).map(id => {
      const index = selected.indexOf(id);
      return <div className="choice-row" key={id} data-position={index} data-moving={moving===id}>
        {ordered&&selected.length>1&&index>=0&&<span aria-hidden="true" className="drag-dot" onPointerDown={e=>{
          if(e.button!==0||!e.isPrimary)return;
          e.currentTarget.closest('fieldset')!.setPointerCapture(e.pointerId);
          drag.current={pointer:e.pointerId,start:selected,id};mark(id);
        }}>⠿</span>}
        <label><input type="checkbox" checked={index >= 0} disabled={index < 0 && limit != null && selected.length >= limit}
          onChange={() => update(index < 0 ? [...selected, id] : selected.filter(key => id !== key))} />{label(id)}</label>
        {ordered && index >= 0 && <>
          <button type="button" aria-label={'Move ' + label(id) + ' up'} disabled={!index} onClick={() => move(index, -1)}>↑</button>
          <button type="button" aria-label={'Move ' + label(id) + ' down'} disabled={index === selected.length - 1} onClick={() => move(index, 1)}>↓</button>
        </>}
      </div>;
    })}
  </fieldset>;
}

type Appearance = Pick<Preferences, 'layout' | 'accent'>;
const layoutInfo = {
  bookshelf: ['Bookshelf', 'Favorites and cover shelves'],
  spotlight: ['Spotlight', 'A featured title above your shelves'],
  journal: ['Journal', 'Diary entries grouped by activity'],
} as const;
export function AppearancePicker({ value, change }: { value: Appearance; change: (patch: Appearance) => void }) {
  const layout = value.layout ?? defaultAppearance.layout;
  const color = value.accent ?? defaultAppearance.accent;
  const selected = color === 'amber' ? 'apricot' : color === 'jade' ? 'sage' : color === 'iris' ? 'lilac' : color;
  return <>
    <fieldset className="layout-picker" data-accent={color} style={accentStyle(color)}>
      <legend>Overview layout</legend>
      <div>{layouts.map(id => <button type="button" key={id} aria-pressed={layout === id}
        onClick={() => change({ layout:id })}>
        <span className={'layout-sketch ' + id} aria-hidden="true"><i /><i /><i /><i /></span>
        <strong>{layoutInfo[id][0]}</strong> <small>{layoutInfo[id][1]}</small>
      </button>)}</div>
    </fieldset>
    <fieldset className="visual-options color-picker"><legend>Accent</legend>
      {accents.map(accent => <button key={accent} type="button" data-accent={accent} aria-pressed={selected === accent}
        onClick={() => change({ accent })}><span />{accent[0].toUpperCase() + accent.slice(1)}</button>)}
      <label className="custom-color" data-selected={color.startsWith('#')}>
        <input type="color" aria-label="Custom accent" value={color.startsWith('#')?color:'#92baff'}
          onChange={e=>change({accent:e.target.value})} />Custom
      </label>
      <div className="accent-demo" data-accent={color} style={accentStyle(color)}>
        <span aria-hidden="true">★★★★☆</span> Accents save privately as you choose. Dark colors are lightened for readability.
      </div>
    </fieldset>
  </>;
}

export function WorkspaceSettings({ state, preferences, save, busy, panel, choose }: EditorProps & { state:LibraryState; choose:PickAccent; preferences?: Preferences;panel?:string }) {
  const [appearance, setAppearance] = useState<Appearance>({ layout: preferences?.layout ?? defaultAppearance.layout, accent: preferences?.accent ?? defaultAppearance.accent });
  const [visible, setVisible] = useState(preferences?.visibleTypes ?? [...types]);
  const [order, setOrder] = useState(preferences?.sections ?? [...sections]);
  const collected=new Set(state.records.filter(r=>!r.deletedAt).map(r=>r.workId));
  const picks=state.works.filter(w=>visible.includes(w.type)&&collected.has(w.id)).slice(0,6);
  return <section id="workspace" className="settings-section">
    <h3>Workspace</h3>
    <p className="muted">Only you see these settings. Choose a visitor layout separately in Profile.</p>
    {panel!=='library'&&<AppearancePicker value={appearance} change={patch => {
      setAppearance({ ...appearance, ...patch });
      if(patch.accent)choose({scope:'workspace',accent:patch.accent});
    }} />}
    {panel!=='appearance'&&<><p className="muted">Choose and reorder categories across devices. Hiding one keeps its records, imports and public visibility unchanged. Review shared items in Sharing. Reset restores Movies, TV shows, Anime and Games.</p>
    <div className="settings-columns">
      <Choices legend="Your categories" options={types} selected={visible} update={setVisible} label={t => typeNames[t]} />
      <div><Choices legend="Home sections" options={sections} selected={order} update={setOrder} label={id => sectionNames[id]} />
        <div className="order-preview" aria-label="Home preview">
          <p className="folio-label">Home preview</p>
          {order.map(id=><div key={id} data-preview={id}><strong>{sectionNames[id]}</strong>
            <span>{id==='shelves'||id==='plans'?picks.map(w=><Cover key={w.id} work={w}/>):[1,2,3].map(i=><i key={i}/>)}</span>
          </div>)}
          {!order.length&&<p>No sections selected.</p>}
        </div><p className="muted">Drag the handles or use arrows. This previews the order with sample covers. Empty sections stay hidden on Home.</p>
      </div>
    </div></>}
    <div className="editor-actions">
      <button className="primary" disabled={busy} onClick={() => save({ op: 'workspace', ...appearance, visibleTypes: visible, sections: order }, 'Workspace saved.')}>Save workspace</button>
      <button className="secondary" disabled={busy} onClick={() => { if(panel!=='library')setAppearance(defaultAppearance); if(panel!=='appearance'){setVisible([...starterCategories]); setOrder([...sections]);} }}>Reset workspace</button>
    </div>
  </section>;
}

export function SharingReview({ state, openWork, editList, editEvent }: {
  state: LibraryState; openWork: (work: Work) => void; editList: (list: LibraryList) => void; editEvent: (event: DiaryEvent) => void;
}) {
  const works = new Map(state.works.map(w => [w.id, w]));
  const shared = (item: { visibility: string; deletedAt?: string | null }) => !item.deletedAt && item.visibility === 'public';
  const labels=musicLabels(state);
  const records = state.records.filter(shared);
  const lists = state.lists.filter(shared);
  const events = state.events.filter(shared);
  const [limit, setLimit] = useState(20);
  const total = records.length + lists.length + events.length;
  return <details className="order-options"><summary>Review shared items ({total})</summary>
    <p className="muted">Sharing is independent for each item, including hidden categories. A public list or diary entry can still show a private collection title.</p>
    <ul className="share-review">
      {lists.slice(0, limit).map(list => <li key={list.id}><button className="text-button" onClick={() => editList(list)}>{list.name}</button><span>List</span></li>)}
      {records.slice(0, Math.max(0, limit - lists.length)).map(record => {
        const work = works.get(record.workId)!;
        return <li key={work.id}><button className="text-button" onClick={() => openWork(work)}>{labels.title(work)}</button><span>{typeNames[work.type]}</span></li>;
      })}
      {events.slice(0, Math.max(0, limit - lists.length - records.length)).map(event =>
        <li key={event.id}><button className="text-button" onClick={() => editEvent(event)}>{labels.title(works.get(event.workId))}</button><span>Diary · {event.date ?? 'Undated'}</span></li>)}
    </ul>
    {limit < total && <button className="secondary" onClick={() => setLimit(n => n + 20)}>Show more</button>}
  </details>;
}
