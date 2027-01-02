// Loaded only in the synthetic owner server.
const original=globalThis.fetch;
globalThis.fetch=async(input,options)=>{
  const url=new URL(input instanceof Request?input.url:input);
  if(url.hostname!=='api.themoviedb.org')return original(input,options);
  const headers=new Headers(input instanceof Request?input.headers:options?.headers);
  if(headers.get('authorization')!=='Bearer synthetic-screen' || url.search!=='?external_source=imdb_id')
    return new Response('',{status:400});
  const row={id:321,title:'Signal Hill',release_date:'2020-02-01'};
  if(url.pathname==='/3/find/tt1234567')return Response.json({movie_results:[row],tv_results:[]});
  if(url.pathname==='/3/find/tt7654321')return Response.json({movie_results:[row,{...row,id:322}]});
  return new Response('',{status:429});
};
