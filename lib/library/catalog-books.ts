import { z } from 'zod';
import { isbnSchema } from './books.ts';

// Search results are candidates, never collection records. In particular, an
// Open Library edition ID cannot tell us which format the reader has.
export type EditionMatch = {
  title:string; authors:string[]; publisher?:string; isbn?:string;
  openLibrary:{work:string;edition:string};
};
const names=z.array(z.string().trim().min(1).max(200)).max(40).catch([]);
const title=z.string().trim().min(1).max(500);
const result=z.object({
  key:z.string().regex(/^(?:\/works\/)?OL\d{1,14}W$/),title,author_name:names,
  editions:z.object({docs:z.array(z.unknown())}),
});
const edition=z.object({
  key:z.string().regex(/^(?:\/books\/)?OL\d{1,14}M$/),title:title.optional(),
  isbn:z.array(z.string()).catch([]),publisher:names,
});
function candidates(raw:unknown) {
  const matches=new Map<string,EditionMatch>();
  for(const item of z.object({docs:z.array(z.unknown())}).parse(raw).docs.slice(0,12)) {
    const row=result.safeParse(item);
    if(!row.success) continue;
    for(const entry of row.data.editions.docs.slice(0,5)) {
      const parsed=edition.safeParse(entry);
      if(!parsed.success) continue;
      const data=parsed.data, key=data.key.replace('/books/','');
      if(matches.has(key)) continue;
      const isbn=data.isbn.map(value=>isbnSchema.safeParse(value)).find(v=>v.success)?.data;
      matches.set(key,{title:data.title ?? row.data.title,authors:row.data.author_name,
        publisher:data.publisher[0],isbn,openLibrary:{work:row.data.key.replace('/works/',''),edition:key}});
    }
  }
  return [...matches.values()].slice(0,12);
}

export function createBookCatalog(contact:()=>string, transport:typeof fetch = fetch) {
  const available=()=>z.email().max(180).safeParse(contact()).success;
  const accepts=(id:string)=>/^OL\d{1,14}M$/.test(id);
  let nextRequest=0;
  let cache:{query:string;expires:number;items:EditionMatch[]}|undefined;
  async function search(query:string) {
    if (!available()) throw new Error('Book catalog disabled.');
    const now=Date.now();
    if (cache?.query===query && cache.expires>now) return cache.items;
    if (now<nextRequest) throw new Error('Please wait before searching again.');
    nextRequest=now+1000;
    const url=new URL('https://openlibrary.org/search.json');
    url.searchParams.set('q',query);
    url.searchParams.set('limit','12');
    url.searchParams.set('fields','key,title,author_name,editions,editions.key,editions.title,editions.isbn,editions.publisher');
    const response=await transport(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000),
      headers:{'User-Agent':'TasteLog ('+contact()+')',Accept:'application/json'}});
    if (response.status===429) nextRequest=Date.now()+60000;
    if (!response.ok) throw new Error('Open Library is unavailable.');
    const items=candidates(await response.json());
    cache={query,expires:Date.now()+60000,items};
    return items;
  }
  return {available,accepts,search,async details(id:string) {
    if (!accepts(id)) throw new Error('Invalid edition ID.');
    const options=await search('edition_key:'+id);
    const match=options.find(item=>item.openLibrary.edition===id);
    if (!match) throw new Error('No exact edition match.');
    return match;
  }};
}
