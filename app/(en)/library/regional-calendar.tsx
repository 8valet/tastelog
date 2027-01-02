import {useRef,useState} from 'react';
import type {LibraryState,Work} from '../../../lib/library/model';
import {dateMatches,dueSoon,readCalendar,type Release} from '../../../lib/library/regional';
import {useChoice} from './journal-tools';
import type {Actions} from './identity';

export function ReleaseNotice({state,today,open}:{state:LibraryState;today:string;open:(w:Work)=>void}){
  const [mode]=useChoice('release-alerts',['off','on']);
  const [dismissed,dismiss]=useState('');
  if(mode!=='on'||dismissed===today)return null;
  const soon=dueSoon(state,today);
  if(!soon.length)return null;
  return <aside className="utility" aria-label="Release reminders">
    <h3>Today and tomorrow</h3>
    {soon.map(({work,date})=><div key={work.id} className="detail-actions">
      <span>{date===today?'Today':'Tomorrow'}</span>
      <button className="text-button" onClick={()=>open(work)}>{work.title}</button>
    </div>)}
    <button className="secondary" onClick={()=>dismiss(today)}>Dismiss</button>
  </aside>;
}

const sample=JSON.stringify([
  {region:'SA',title:'Winter Orchard',type:'movies',year:2027,date:'2027-10-10',confirmed:true},
  {region:'GB',title:'Winter Orchard',type:'movies',year:2027,date:'2027-10-14',confirmed:true}
],null,2);

export function RegionalCalendar({state,today,category,busy,save}:Actions & {today:string;category:Work['type']|''}){
  const [region,setRegion]=useState('');
  const [rows,setRows]=useState<Release[]>([]);
  const [error,setError]=useState('');
  const [mode,setMode]=useChoice('release-alerts',['off','on']);
  const sequence=useRef(0);
  const matches=dateMatches(state,rows,region,today,category);
  const regions=[...new Set(rows.map(r=>r.region))].sort();
  return <>
    <label className="check-label"><input type="checkbox" checked={mode==='on'} onChange={e=>setMode(e.target.checked?'on':'off')}/>
      Show today’s and tomorrow’s releases on my private homepage on this device</label>
    <details className="utility"><summary>Review regional dates</summary>
      <p className="muted">Open a local JSON calendar, choose a region and confirm each date. Only unique matches by title, category and year are shown. Titles with a date are skipped. The file stays on this device.</p>
      <a className="text-button" href={'data:application/json;charset=utf-8,'+encodeURIComponent(sample)} download="example-releases.json">Download fictional Saudi Arabia and UK example</a>
      <label className="form-field">Calendar file<input type="file" accept=".json,application/json" disabled={busy} onChange={async e=>{
        const generation=++sequence.current;
        const file=e.target.files?.[0];e.target.value='';
        setRows([]);setError('');setRegion('');
        if(!file)return;
        try{
          if(file.size>500000)throw Error('Choose a calendar under 500 KB.');
          const result=readCalendar(await file.text());
          if(generation===sequence.current)setRows(result);
        }catch(err){if(generation===sequence.current)setError(err instanceof Error?err.message:'Cannot open file.');}
      }}/></label>
      {error&&<p role="alert">{error}</p>}
      {!!rows.length&&<label className="form-field">Release region<select disabled={busy} value={region} onChange={e=>setRegion(e.target.value)}>
        <option value="">Choose a region</option>
        {regions.map(code=><option key={code} value={code}>{new Intl.DisplayNames(['en'],{type:'region'}).of(code)} ({code})</option>)}
      </select></label>}
      {region&&<p role="status">{matches.length} confirmed matches without saved dates</p>}
      {matches.map(({work,date})=><div className="detail-actions" key={work.id}>
        <span>{work.title} · {work.year} · {date}</span>
        <button className="secondary" disabled={busy} onClick={()=>save({op:'edit',workId:work.id,patch:{releaseDate:date}},'Private release date saved.')}>Save date for {work.title}</button>
      </div>)}
    </details>
  </>;
}
