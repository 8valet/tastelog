import {configured} from '../../../lib/library/server';

export const dynamic='force-dynamic';

// Keep this probe anonymous, bounded and independent of any visitor cookies.
export async function GET(){
  let ready=false;
  if(configured()){
    try{
      const url=new URL('/rest/v1/library_public',process.env.NEXT_PUBLIC_SUPABASE_URL);
      url.searchParams.set('select','revision');
      url.searchParams.set('limit','0');
      const result=await fetch(url,{
        headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!},
        signal:AbortSignal.timeout(4500),cache:'no-store',redirect:'error'
      });
      ready=result.ok&&result.headers.get('content-type')?.includes('application/json')===true;
      await result.body?.cancel();
    }catch{ /* Report only availability. */ }
  }
  return Response.json({ready},{status:ready?200:503,headers:{'Cache-Control':'no-store'}});
}
