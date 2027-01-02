import { bookResults } from './books-catalog.mjs';
const original=globalThis.fetch;
globalThis.fetch=async (input,options)=>{
  const url=new URL(input instanceof Request?input.url:input);
  if(url.hostname!=='openlibrary.org') return original(input,options);
  if(url.pathname!=='/search.json' || url.searchParams.get('q')!=='House of Birch') return new Response('',{status:429});
  return Response.json(bookResults);
};
