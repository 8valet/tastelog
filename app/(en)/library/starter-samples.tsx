import {typeNames,type MediaType} from '../../../lib/library/media';
import type {ImportRow} from '../../../lib/library/transfer';
import type {Actions} from './identity';

const samples:Record<MediaType,[string,string]>={
  movies:['Winter Orchard',''],tv:['Night Platform',''],anime:['Glass Lantern',''],
  games:['Copper Coast',''],books:['The Green Gate','Lena Lake'],music:['Quiet Satellites','Moon Library'],
  comics:['Paper Forest','']
};
export function StarterSamples({categories,busy,save}:Pick<Actions,'busy'|'save'>&{categories:readonly MediaType[]}){
  const rows=categories.map((type):ImportRow=>{
    const [title,creator]=samples[type];
    const active=type==='tv'||type==='anime';
    return {title,type,creator,year:2027,rating:null,status:active?'active':'backlog',
      progress:active?2:0,review:'',date:null};
  });
  return <details className="utility"><summary>Try a sample library</summary>
    <p className="muted">Add one fictional title per selected category. These private records stay until you remove them from your collection.</p>
    <ul>{rows.map(r=><li key={r.type}>{r.title} · {typeNames[r.type]}</li>)}</ul>
    <button className="secondary" disabled={busy||!rows.length}
      onClick={()=>save({op:'transfer',rows},'Private samples added.')}>Add private samples</button>
  </details>;
}
