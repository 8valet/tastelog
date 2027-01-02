import {useMemo,useRef,useState} from 'react';
import {types,typeNames,type Work} from '../../../lib/library/model';
import {csvColumns,fields,type Columns,parseTransfer,reviewRows,type ImportRow} from '../../../lib/library/transfer';
import type {Actions} from './identity';

export function TransferReview({state,save,busy,startOpen,repair}:Actions & {startOpen:boolean;repair:(w:Work)=>void}){
  const [expanded,expand]=useState(startOpen);
  const [type,category]=useState<ImportRow['type']>('movies');
  const [csv,keep]=useState('');
  const [header,columns]=useState<string[]>([]);
  const [mapping,map]=useState<Columns>({});
  const [scale,rate]=useState<5|10>(5);
  const [rows,preview]=useState<ImportRow[]>([]);
  const [picks,choose]=useState<number[]>([]);
  const [error,warn]=useState('');
  const [history,match]=useState(false);
  const [page,turn]=useState(0);
  const generation=useRef(0);
  function clear(){
    match(false);generation.current++;preview([]);choose([]);warn('');turn(0);
  }
  function reset(){
    clear();keep('');columns([]);map({});rate(5);
  }
  function parse(data:string,custom?:Columns,stars:5|10=5){
    clear();
    try{preview(parseTransfer(data,type,custom,stars));}
    catch(e){warn(e instanceof Error?e.message:'Check your CSV columns.');}
  }
  const start=page*25;
  const reviewed=useMemo(()=>rows.length?reviewRows(state,rows,history):[],[state,rows,history]);
  const picked=new Set(picks);
  const ready=reviewed.flatMap(({issue},i)=>issue?[]:[i]);
  const selected=ready.filter(i=>picked.has(i)).map(i=>rows[i]);
  const request=state.applied.at(-1);
  const prefix='manual:transfer:'+request+':';
  const added=request?state.works.filter(w=>w.id.startsWith(prefix)&&/^\d+$/.test(w.id.slice(prefix.length))):[];
  const dates=request?state.events.filter(e=>e.id.startsWith('event:'+prefix)).length:0;
  const hidden=new Set(selected.filter(r=>state.preferences&&!state.preferences.visibleTypes.includes(r.type)).map(r=>typeNames[r.type]));
  return <section className="settings-section migration">
    <h3>Migration center</h3>
    <p className="muted">Bring over your titles and ratings. Review the matches first. Imports stay private.</p>
    {request&&(added.length>0||dates>0)&&<div className="migration-receipt">
      <strong>Last import · {added.length} {added.length===1?'title':'titles'} · {dates} diary {dates===1?'entry':'entries'}</strong>
      <p>You can undo the entire import until your next edit.</p>
      <button className="secondary" disabled={busy} onClick={()=>save({op:'undo-transfer',request},'Import undone.')}>Undo import</button>
      {added.length>0&&<details><summary>Review covers and metadata</summary>
        <p>Search your configured catalogs one title at a time. Confirm each match before saving. Find the full queue under Review imported titles.</p>
        {added.slice(0,12).map(w=><button className="text-button" key={w.id} onClick={()=>repair(w)}>Review {w.title}</button>)}</details>}
    </div>}
    <details className="utility" open={expanded} onToggle={e=>expand(e.currentTarget.open)}><summary>Import titles from CSV or MyAnimeList XML</summary>
      <div className="migration-sources">
        <div><strong>Letterboxd</strong><small>Diary, ratings or watchlist CSV. Only watched dates create diary entries.</small></div>
        <div><strong>Goodreads</strong><small>Shelf CSV with author, ISBN, publisher, pages and date read.</small></div>
        <div><strong>MyAnimeList</strong><small>Uncompressed XML for anime or manga. Scores are halved. Personal fields are skipped.</small></div>
        <div><strong>Other spreadsheets</strong><small>Export a CSV with a title column or map your own. Albums need an artist.</small></div>
      </div>
      <p className="muted">Up to 2 MB and 5,000 rows. Dated reviews go to your private diary. Others become private notes. Covers and links are skipped. Reopen the same file to resume and skip saved titles.</p>
      <label className="form-field">Default category<select disabled={busy} value={type} onChange={e=>{reset();category(e.target.value as ImportRow['type']);}}>
        {types.map(t=><option key={t} value={t}>{typeNames[t]}</option>)}</select></label>
      <label className="form-field">Preview CSV or MyAnimeList XML<input type="file" disabled={busy} accept=".csv,.xml,text/csv,text/xml,application/xml" onChange={async e=>{
        const file=e.target.files?.[0];e.target.value='';reset();
        const id=generation.current;
        if(!file)return;
        try{
          if(file.size>2000000)throw Error('Use a file under 2 MB.');
          const data=await file.text();
          if(id!==generation.current)return;
          if(data.trimStart().startsWith('<')){
            const {parseMal}=await import('../../../lib/library/mal-import');
            if(id===generation.current)preview(parseMal(data));
          }
          else{const labels=csvColumns(data);columns(labels);keep(data);parse(data);}
        }catch(e){if(id===generation.current)warn(e instanceof Error?e.message:'Cannot open this file.');}
      }}/></label>
      {csv&&<details className="utility" open={!!error||Object.keys(mapping).length>0}>
        <summary>Map CSV columns</summary>
        <p>Uses the default category. Choose each column once. Skip dates unless they are film watches or book completions. Use whole numbers for scores out of ten.</p>
        <div className="migration-mapping">{fields.filter(f=>type==='books'||!['isbn','pages','publisher'].includes(f)).map(field=><label key={field} className="form-field">{field==='isbn'?'ISBN':field[0].toUpperCase()+field.slice(1)} column
          <select disabled={busy} value={mapping[field]??''} onChange={e=>{
            const next={...mapping};clear();
            if(e.target.value==='')delete next[field];else next[field]=Number(e.target.value);
            map(next);
          }}><option value="">{field==='title'?'Choose a column':'Skip'}</option>
            {header.map((h,i)=><option key={i} value={i}>{i+1} · {h.slice(0,60)}</option>)}</select></label>)}
          <label className="form-field">Score scale<select value={scale} disabled={busy} onChange={e=>{clear();rate(e.target.value==='10'?10:5);}}>
            <option value="5">Out of 5</option><option value="10">Out of 10</option></select></label></div>
        <div className="detail-actions"><button className="secondary" disabled={busy||mapping.title===undefined} onClick={()=>parse(csv,mapping,scale)}>Preview mapped rows</button>
          <button className="text-button" disabled={busy} onClick={()=>{map({});rate(5);parse(csv);}}>Detect columns again</button></div>
      </details>}
      {error&&<p role="alert">{error}</p>}
      {!!rows.length&&<>
      {rows.some(r=>r.date)&&<label className="check-label"><input type="checkbox" disabled={busy} checked={history} onChange={e=>{choose([]);match(e.target.checked);}}/>Match additional dates to saved films and books by exact title and year, plus author for books. Import the title first, then select more dates.</label>}
      <p role="status">{rows.length} rows · {ready.length} ready · {rows.length-ready.length} blocked · {selected.length} selected</p>
      <div className="detail-actions">
        <button className="secondary" disabled={busy||!ready.length} onClick={()=>choose(ready)}>Select all ready</button>
        <button className="secondary" disabled={busy} onClick={()=>choose([...new Set([...picks,...ready.filter(i=>i>=start&&i<start+25)])])}>Select page</button>
        <button className="text-button" disabled={busy} onClick={()=>choose([])}>Clear selection</button>
      </div>
      {hidden.size>0&&<p>Hidden in your library · {[...hidden].join(', ')}. Enable these categories in Library settings to see the imported titles.</p>}
      {rows.length>25&&<p className="muted">Showing {start+1}–{Math.min(rows.length,start+25)} of {rows.length} rows</p>}
      <div key={page} className="migration-rows" role="region" aria-label="Preview rows" tabIndex={0}>
      {reviewed.slice(start,start+25).map(({row,issue,target},offset)=>{
        const i=start+offset,checked=picked.has(i)&&!issue;
        return <label className="check-label" key={i}><input type="checkbox" checked={checked} disabled={busy||!!issue}
          onChange={()=>choose(checked?picks.filter(n=>n!==i):[...picks,i])}/>
          <span style={{overflowWrap:'anywhere',minWidth:0}}>{row.title} {row.year} · {typeNames[row.type]} · {row.status}
            {row.creator&&' · '+row.creator}{row.isbn&&' · ISBN '+row.isbn}{row.publisher&&' · '+row.publisher}{row.pages&&' · '+row.pages+' pages'}{row.rating&&' · '+row.rating+'/5'}{row.date&&' · '+row.date}{row.progress>0&&' · Progress '+row.progress}
            {target&&!issue&&' · Private diary only'}{issue&&' · '+issue}{row.review&&<small style={{display:'block'}}>{row.review}</small>}</span></label>;
      })}
      </div>
      <div className="detail-actions">
        {page>0&&<button className="secondary" onClick={()=>turn(page-1)}>Previous rows</button>}
        {rows.length>start+25&&<button className="secondary" onClick={()=>turn(page+1)}>Next rows</button>}
        <button className="primary" disabled={busy||!selected.length} onClick={async()=>{
          if(await save({op:'transfer',history,rows:selected},'Imported privately.'))choose([]);
        }}>Import {selected.length} privately</button>
        <button className="secondary" disabled={busy} onClick={reset}>Clear preview</button>
      </div>
    </>}
    </details>
  </section>;
}
