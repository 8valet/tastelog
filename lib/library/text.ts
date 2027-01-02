export function searchKey(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[Łł]/g, 'l').replace(/[Đđ]/g, 'd').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
type Searchable = { title: string; aliases?: string[]; book?: {authors:string[]}; music?: {credits:string[]; edition?:string; release?:string} };
function titleFields(work: Searchable) {
  return [work.title, ...(work.aliases || []), ...(work.book?.authors ?? []), ...(work.music?.credits ?? []),
    work.music?.edition ?? '', work.music?.release ?? ''].map(searchKey);
}
function matches(words: string[],fields:string[]) {
  return words.every(word => fields.some(field => field.includes(word)));
}
export function matchesTitle(work: Searchable, query: string) {
  const term=searchKey(query);
  return !term||matches(term.split(' '),titleFields(work));
}

// Bind the index to one visible snapshot. Keep it in the open dialog only.
export function titleSearch<T extends Searchable>(works: T[]) {
  const index=works.map(work=>({work,fields:titleFields(work)}));
  return (query:string)=>{
    const term=searchKey(query);
    if(!term)return works;
    const words=term.split(' ');
    const prefix:T[]=[],other:T[]=[];
    for(const {work,fields} of index){
      if(!matches(words,fields))continue;
      (fields[0].startsWith(term)?prefix:other).push(work);
    }
    return prefix.concat(other);
  };
}
