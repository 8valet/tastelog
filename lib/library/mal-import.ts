import {importRow,type ImportRow} from './transfer.ts';

const statuses=new Map([
  ['watching','active'],['reading','active'],['completed','completed'],
  ['on-hold','paused'],['on hold','paused'],['dropped','dropped'],
  ['plan to watch','backlog'],['plan to read','backlog']
]);

// Parse only bounded, local XML. Never render markup, follow links or copy account fields.
export function parseMal(text:string):ImportRow[]{
  if(text.length>2000000||/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text))
    throw Error('Use plain MyAnimeList XML under 2 MB without document types or external entities.');
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.documentElement.localName!=='myanimelist'||doc.querySelector('parsererror'))
    throw Error('Choose a valid MyAnimeList XML export.');
  const entries=Array.from(doc.documentElement.children).filter(e=>['anime','manga'].includes(e.tagName));
  if(!entries.length||entries.length>5000)throw Error('Choose an XML file with 1 to 5,000 anime or manga entries.');
  return entries.map((entry,index)=>{
    const manga=entry.tagName==='manga';
    const read=(key:string)=>entry.querySelector(':scope > '+key)?.textContent?.trim()??'';
    const score=Number(read('my_score')||0);
    const status=statuses.get(read('my_status').toLowerCase());
    const parsed=importRow.safeParse({
      title:read(manga?'manga_title':'series_title'),type:manga?'comics':'anime',
      status,rating:score===0?null:score/2,year:null,creator:'',review:'',date:null,
      progress:Number(read(manga?'my_read_chapters':'my_watched_episodes')||0)
    });
    if(!parsed.success)throw Error('Check the title, status, score or progress of XML entry '+(index+1)+'.');
    return parsed.data;
  });
}
