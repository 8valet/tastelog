import {parseQuickLink} from '../../../../lib/library/quick-add';

export async function POST(request:Request){
  const fail=()=>new Response('Share one supported catalog link or paste it into Quick Add.',{status:400});
  if(request.headers.get('content-type')?.split(';')[0]!=='application/x-www-form-urlencoded' || !request.body)return fail();
  const reader=request.body.getReader(),decoder=new TextDecoder();
  let size=0,raw='';
  while(true){
    const {value,done}=await reader.read();
    if(done)break;
    if((size+=value.byteLength)>5000){await reader.cancel();return fail();}
    raw+=decoder.decode(value,{stream:true});
  }
  const form=new URLSearchParams(raw+decoder.decode());
  if([...form.keys()].some(k=>!['url','text'].includes(k)||form.getAll(k).length!==1))return fail();
  const links=[...form.values()].map(s=>s.trim()).filter(Boolean);
  const params=new URLSearchParams({quickAdd:links[0]??''});
  if(links.length!==1 || !parseQuickLink(params))return fail();
  return new Response(null,{status:303,headers:{Location:'/admin/library?'+params,'Cache-Control':'no-store'}});
}
