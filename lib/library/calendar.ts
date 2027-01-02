import type {LibraryState,Work} from './model.ts';
export function upcoming(state:LibraryState,today:string,category:Work['type']|''){
  const works=new Map(state.works.filter(w=>!category||w.type===category).map(w=>[w.id,w]));
  return state.records.flatMap(r=>{
    const work=works.get(r.workId);
    return work&&!r.deletedAt&&r.releaseDate&&r.releaseDate>=today?[{work,date:r.releaseDate}]:[];
  }).sort((a,b)=>a.date.localeCompare(b.date)||a.work.title.localeCompare(b.work.title));
}

// Fold at UTF-8 character boundaries. User input stays inside the SUMMARY field.
function fold(line:string){
  const encoder=new TextEncoder();
  let out='',length=0;
  for(const c of line){
    const n=encoder.encode(c).length;
    if(length+n>75){out+='\r\n ';length=1;}
    out+=c;length+=n;
  }
  return out;
}

export function reminder(title:string,date:string,id:string,now:Date){
  const summary=title.replace(/[\x00-\x1F\x7F]/g,' ').replace(/[\\,;]/g,'\\$&');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TasteLog//Release calendar//EN',
    'BEGIN:VEVENT','UID:'+id+'@tastelog.local','DTSTAMP:'+now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),
    'DTSTART;VALUE=DATE:'+date.replaceAll('-',''),fold('SUMMARY:'+summary),
    'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Release tomorrow','TRIGGER:-P1D','END:VALARM',
    'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
