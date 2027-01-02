import type {NextRequest} from 'next/server';
import {libraryOrigin} from '../../../lib/library/origin';
import {screenManifest,screenAction} from '../../../lib/library/screen-addon';

// Public stateless protocol responses only. CORS never applies to the library API.
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, OPTIONS',
  'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
export function OPTIONS(){return new Response(null,{status:204,headers});}
export async function GET(request:NextRequest,{params}:{params:Promise<{parts:string[]}>}){
  const {parts}=await params;
  const site=process.env.SITE_URL;
  const origin=libraryOrigin(request,site);
  // Never build external links using an arbitrary public Host header.
  if(!origin || (!site && !/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin))
    || request.nextUrl.search) return new Response(null,{status:404,headers});
  if(parts.length===1 && parts[0]==='manifest.json')return Response.json(screenManifest,{headers});
  const [resource,type,file]=parts;
  if(parts.length!==3 || resource!=='stream' || !file.endsWith('.json'))return new Response(null,{status:404,headers});
  return Response.json({streams:screenAction(origin,type,file.slice(0,-5))},{headers});
}
