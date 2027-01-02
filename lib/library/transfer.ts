import {isbnSchema} from './books.ts';
import { z } from 'zod';
import { statuses, types } from './media.ts';
import { searchKey } from './text.ts';
import type { LibraryState, Work } from './model.ts';

export const importRow=z.object({
  type:z.enum(types), title:z.string().trim().min(1).max(500),
  year:z.number().int().min(1800).max(2200).nullable(),
  rating:z.number().min(.5).max(5).multipleOf(.5).nullable(),
  status:z.enum(statuses), creator:z.string().trim().max(200),
  date:z.iso.date().nullable(), review:z.string().max(20000),
  isbn:isbnSchema.optional(),publisher:z.string().trim().min(1).max(200).optional(),
  pages:z.number().int().positive().max(1000000).optional(),
  progress:z.number().int().min(0).max(100000),
}).strict().refine(row=>!['books','music'].includes(row.type)||!!row.creator)
  .refine(row=>row.type==='books'||(!row.isbn&&!row.pages&&!row.publisher))
  .refine(row=>!row.date||['movies','books'].includes(row.type))
  .refine(row=>!row.progress||['anime','tv','comics'].includes(row.type))
  .refine(row=>!!searchKey(row.title));
export type ImportRow=z.infer<typeof importRow>;
export const transferCommand=z.object({
  op:z.literal('transfer'), history:z.boolean().optional(), rows:z.array(importRow).min(1).max(5000)
}).strict();

// Equivalent ISBN-10 and 978-prefixed ISBN-13 forms have different check digits.
// Only compare values already validated by isbnSchema.
function sameEdition(a:string,b?:string){
  const key=(isbn:string)=>isbn.length===10?'978'+isbn.slice(0,9):isbn.slice(0,12);
  return !!b&&key(a)===key(b);
}

// Deliberately conservative. Ambiguous editions and previously removed titles
// require manual review. Never revive an old ID or merge user data on import.
export function reviewRows(state:LibraryState, rows:ImportRow[],history=false){
  const titles=new Map<string,Set<string>>();
  const works=new Map(state.works.map(w=>[w.id,w]));
  const active=new Set(state.records.filter(r=>!r.deletedAt).map(r=>r.workId));
  for(const work of state.works){
    for(const name of [work.title,...work.aliases??[]]){
      const key=work.type+'|'+searchKey(name);
      if(!titles.has(key))titles.set(key,new Set());
      titles.get(key)!.add(work.id);
    }
  }
  const dates=new Set(state.events.map(e=>e.workId+'|'+e.date));
  const seen=new Set<string>();
  return rows.map(row=>{
    const key=row.type+'|'+searchKey(row.title);
    const matches=titles.get(key);
    const id=matches?.size===1?[...matches][0]:undefined;
    const work=id&&active.has(id)?works.get(id):undefined;
    // History can only attach to an unambiguous, active, exact title and year.
    const target=history&&work&&row.date&&row.year&&work.year===row.year&&
      work.title.toLowerCase()===row.title.toLowerCase()&&
      (row.type==='movies'||(row.type==='books'&&(!row.isbn||sameEdition(row.isbn,work.book?.isbn))&&work.book?.authors.some(a=>a.toLowerCase()===row.creator.toLowerCase())))
      ?work.id:undefined;
    if(target){
      const day=target+'|'+row.date;
      const issue=dates.has(day)?'Already logged or removed on this date':'';
      dates.add(day);
      return {row,issue,target};
    }
    const issue=matches?'Already known or removed':seen.has(key)?'Repeated in file':'';
    seen.add(key);
    return {row,issue,target:undefined};
  });
}

function splitCSV(raw:string) {
  const rows:string[][]=[];
  let row:string[]=[],value='',quoted=false,closed=false;
  for(let i=0;i<=raw.length;i++){
    const c=raw[i]??'\n';
    if(quoted){
      if(c!=='"')value+=c;
      else if(raw[i+1]==='"'){value+='"';i++;}
      else{quoted=false;closed=true;}
    }else if(c===','||c==='\r'||c==='\n'){
      row.push(value.trim());value='';closed=false;
      if(row.length>150)throw Error('Too many columns.');
      if(c!==','){
        if(row.some(Boolean))rows.push(row);
        if(rows.length>5001)throw Error('Split files larger than 5,000 rows.');
        row=[];
        if(c==='\r'&&raw[i+1]==='\n')i++;
      }
    }else if(c==='"'&&!value&&!closed)quoted=true;
    else if(closed||c==='"')throw Error('Check the CSV quotation marks.');
    else value+=c;
  }
  if(quoted)throw Error('Unclosed quoted field.');
  return rows;
}

export const fields=['title','year','creator','rating','status','date','review','progress','isbn','publisher','pages'] as const;
export type Columns=Partial<Record<typeof fields[number],number>>;
export function csvColumns(text:string){
  if(text.length>2000000)throw Error('Use a file under 2 MB.');
  return splitCSV(text.replace(/^\uFEFF/,''))[0]??[];
}

// Only suggest a cover for a unique title, year and category. The owner still reviews it.
export function exactMatch(work:Work,choices:Work[]){
  if(!work.year)return;
  const shared=(source:string[]=[],candidate:string[]=[])=>source.some(
    value=>!!searchKey(value)&&candidate.some(other=>searchKey(value)===searchKey(other)));
  const matches=choices.filter(w=>{
    if(w.type!==work.type||w.year!==work.year||searchKey(w.title)!==searchKey(work.title))return false;
    if(work.type==='books')return shared(work.book?.authors,w.book?.authors)&&
      (!work.book?.isbn||sameEdition(work.book.isbn,w.book?.isbn));
    if(work.type==='music')return work.music?.kind===w.music?.kind&&shared(work.music?.credits,w.music?.credits);
    return true;
  });
  return matches.length===1?matches[0]:undefined;
}
const statusNames=new Map<string,string>([
  ['read','completed'],['watched','completed'],['played','completed'],['finished','completed'],
  ['currently-reading','active'],['playing','active'],['watching','active'],['in progress','active'],
  ['to-read','backlog'],['want to play','backlog'],['watchlist','backlog'],['plan to watch','backlog'],
  ['did-not-finish','dropped'],['abandoned','dropped'],['on hold','paused']
]);

export function parseTransfer(text:string,category:ImportRow['type'],mapping?:Columns,scale:5|10=5){
  if(text.length>2000000)throw Error('Use a file under 2 MB.');
  const [header,...lines]=splitCSV(text.replace(/^\uFEFF/,''));
  if(mapping){
    const indices=Object.values(mapping);
    if(mapping.title===undefined || !header || new Set(indices).size!==indices.length ||
      indices.some(i=>!Number.isInteger(i)||i<0||i>=header.length))throw Error('Choose a title column and use each column only once.');
  }
  const keys=header?.map((s,i)=>mapping?fields.find(f=>mapping[f]===i)??'unused '+i:s.toLowerCase());
  if(!keys||!lines.length||!keys.some(k=>['name','title'].includes(k))||new Set(keys).size!==keys.length)
    throw Error('Use distinct CSV headers and a Title or Name column.');
  if(lines.length>5000)throw Error('Split files larger than 5,000 rows.');
  return lines.map((cells,i)=>{
    if(cells.length!==keys.length)throw Error('Check the column count on row '+(i+2)+'.');
    const get=(...names:string[])=>names.map(k=>cells[keys.indexOf(k)]).find(Boolean)??'';
    const books=keys.includes('exclusive shelf');
    const film=keys.includes('letterboxd uri')||keys.includes('watched date');
    const date=get('watched date','date read',...(mapping?['date']:[])).replaceAll('/','-')
      .replace(/^(\d{4})-(\d{1,2})-(\d{1,2})$/,(_,y,m,d)=>y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'))||null;
    const shelf=get('status','exclusive shelf').toLowerCase();
    const status=statusNames.get(shelf)??(shelf||(date?'completed':'backlog'));
    const year=get('year','original publication year','year published');
    const rating=get('rating','my rating');
    const book=books||(!film&&category==='books');
    const cleanIsbn=(value:string)=>value.replace(/^="([\dXx -]*)"$/,'$1');
    const isbn=book&&(cleanIsbn(get('isbn13'))||cleanIsbn(get('isbn')));
    const publisher=book&&get('publisher');
    const pages=book&&get('number of pages','pages');
    if(isbn&&!isbnSchema.safeParse(isbn).success)
      throw Error('Check the ISBN on row '+(i+2)+' or skip that column in Map CSV columns.');
    const parsed=importRow.safeParse({
      ...(isbn&&{isbn}),...(publisher&&{publisher}),...(pages&&pages!=='0'&&{pages:Number(pages)}),
      title:get('name','title'),type:books?'books':film?'movies':category,year:year?Number(year):null,
      rating:rating&&rating!=='0'?Number(rating)*5/scale:null,status,creator:get('author','artist','creator'),date,
      review:get('review','my review'),progress:Number(get('progress')||0)
    });
    if(!parsed.success){
      const field=String(parsed.error.issues[0]?.path[0]??'');
      throw Error('Check '+(field==='rating'?'score out of '+scale:field||'category, creator, date and progress')+' on row '+(i+2)+'.');
    }
    return parsed.data;
  });
}
