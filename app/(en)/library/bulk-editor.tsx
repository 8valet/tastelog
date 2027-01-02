import {useState} from 'react';
import {Modal} from './controls';
import {Cover} from './cover';
import {typeNames,statuses} from '../../../lib/library/media';
import type {LibraryRecord,LibraryState,Work} from '../../../lib/library/model';
import type {EditorProps} from './library-settings';

const names={backlog:'Save for later',wishlist:'Wishlist',active:'In progress',completed:'Completed',paused:'Paused',dropped:'Dropped'};

export function BulkEditor({state,works,save,busy,error}:EditorProps & {state:LibraryState;works:Work[];error:string}){
  const [items,select]=useState<Work[]>([]);
  const [ids,check]=useState<string[]>([]);
  const [status,setStatus]=useState<LibraryRecord['status']>('active');
  const records=new Map(state.records.filter(r=>!r.deletedAt&&r.visibility==='private').map(r=>[r.workId,r]));
  const available=works.filter(w=>records.has(w.id)&&w.music?.kind!=='artist'&&(!state.preferences||state.preferences.visibleTypes.includes(w.type)));
  const changed=ids.filter(id=>records.has(id)&&records.get(id)?.status!==status);
  const close=()=>{if(!busy){select([]);check([]);}};
  return <>
    {!!available.length&&<div className="bulk-trigger"><button className="text-button" onClick={()=>select(available)}>Edit multiple titles</button></div>}
    {!!items.length&&<Modal title="Edit multiple titles" close={close}>
      <p className="muted">Private titles on this page only. Changing status keeps your progress and diary intact.</p>
      <label className="form-field">New status<select value={status} onChange={e=>setStatus(e.target.value as LibraryRecord['status'])}>
        {statuses.map(s=><option value={s} key={s}>{names[s]}</option>)}
      </select></label>
      <button className="text-button" disabled={busy} onClick={()=>check(ids.length===items.length?[]:items.map(w=>w.id))}>{ids.length===items.length?'Clear selection':'Select page'}</button>
      <div className="bulk-list">{items.map(w=>{
        const r=records.get(w.id);
        return r&&<label key={w.id}><input type="checkbox" disabled={busy} checked={ids.includes(w.id)} onChange={e=>check(e.target.checked?[...ids,w.id]:ids.filter(id=>id!==w.id))}/>
          <Cover work={w}/><span>{w.title}<small>{typeNames[w.type]} · {names[r.status]}</small></span></label>;
      })}</div>
      {error&&<p role="alert">{error}</p>}
      <div className="editor-actions"><button className="primary" disabled={!changed.length||busy} onClick={async()=>{
        if(await save({op:'batch-status',changes:changed.map(workId=>({workId,status}))},'Updated '+changed.length+' private titles.'))close();
      }}>Update {changed.length} {changed.length===1?'title':'titles'}</button>
      <button className="secondary" disabled={busy} onClick={close}>Cancel</button></div>
    </Modal>}
  </>;
}
