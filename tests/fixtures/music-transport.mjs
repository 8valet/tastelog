import { releaseResults } from './music-catalog.mjs';
const original=globalThis.fetch;
globalThis.fetch=async (input,options)=>{
  const url=new URL(input instanceof Request?input.url:input);
  if(url.hostname!=='musicbrainz.org') return original(input,options);
  return url.pathname==='/ws/2/release' && url.searchParams.get('query')==='Salt Lines'
    ? Response.json(releaseResults) : new Response(null,{status:429});
};
