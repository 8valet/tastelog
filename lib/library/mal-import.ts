import {importRow,type ImportRow} from './transfer.ts';
import {SaxesParser} from 'saxes';

const statuses=new Map([
  ['watching','active'],['reading','active'],['completed','completed'],
  ['on-hold','paused'],['on hold','paused'],['dropped','dropped'],
  ['plan to watch','backlog'],['plan to read','backlog']
]);

const fields=new Set(['series_title','manga_title','my_status','my_score','my_read_chapters','my_watched_episodes']);
const sizeError='Choose an XML file with 1 to 5,000 anime or manga entries.';

// Stream only direct fields of anime and manga entries. Never create a DOM or resolve external resources.
export function parseMal(text:string):ImportRow[]{
  if(text.length>2000000||/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text))
    throw Error('Use plain MyAnimeList XML under 2 MB without document types or external entities.');
  const rows:ImportRow[]=[];
  const parser=new SaxesParser();
  let depth=0,kind='',field='',value='';
  const values=new Map<string,string>();
  const invalid=():never=>{throw Error('Choose a valid MyAnimeList XML export.');};
  parser.on('error',invalid);
  parser.on('doctype',invalid);
  parser.on('opentag',({name})=>{
    depth++;
    if(depth>32||(depth===1&&name!=='myanimelist')||field)invalid();
    if(depth===2&&(name==='anime'||name==='manga')){
      if(rows.length>=5000)throw Error(sizeError);
      kind=name;
      values.clear();
    }
    if(depth===3&&kind&&fields.has(name)){
      if(values.has(name))invalid();
      field=name;
      value='';
    }
  });
  const append=(part:string)=>{if(field)value+=part;};
  parser.on('text',append);
  parser.on('cdata',append);
  parser.on('closetag',()=>{
    depth--;
    if(field){
      values.set(field,value.trim());
      field='';
    }
    if(depth!==1||!kind)return;
    const manga=kind==='manga';
    kind='';
    const read=(key:string)=>values.get(key)??'';
    const score=Number(read('my_score')||0);
    const status=statuses.get(read('my_status').toLowerCase());
    const parsed=importRow.safeParse({
      title:read(manga?'manga_title':'series_title'),type:manga?'comics':'anime',
      status,rating:score===0?null:score/2,year:null,creator:'',review:'',date:null,
      progress:Number(read(manga?'my_read_chapters':'my_watched_episodes')||0)
    });
    if(!parsed.success)throw Error('Check the title, status, score or progress of XML entry '+(rows.length+1)+'.');
    rows.push(parsed.data);
  });
  parser.write(text).close();
  if(!rows.length)throw Error(sizeError);
  return rows;
}
