import type {LibraryRecord,Work} from '../../../lib/library/model';
import {measure} from '../../../lib/library/books';

// Only compare a position with a total measured in the same units.
export function ProgressMeter({work,record}:{work:Work;record:LibraryRecord}){
  if(record.status!=='active')return null;
  const book=work.book?measure(work):undefined;
  const episodes=work.type==='anime'||(work.type==='tv'&&work.seasons===1);
  const total=book?.total??(episodes?work.episodes:null);
  const value=book?record.reading?.position?.value:episodes?record.episodes:null;
  if(!total||value==null||value<=0||value>total)return null;
  return <div className="position-meter">
    <progress value={value} max={total} aria-label={work.title+' progress'}/>
    <span>{Math.floor(value/total*100)}%</span>
  </div>;
}
