import {mediaType,typeNames} from './media';

export const panels:[string,string][]=[['appearance','Appearance'],['library','Library'],['profile','Profile'],['privacy','Privacy'],['integrations','Integrations'],['data','Data and backups'],['all','All settings']];

export function settingsSection(params: Pick<URLSearchParams,'get'|'has'>) {
  return params.has('trakt')?'integrations':panels.find(([id])=>id===params.get('panel'))?.[0]??'all';
}

export function pageLabelFor(params: Pick<URLSearchParams,'get'|'has'>,view=params.get('view')||'overview'){
  const selectedType=mediaType(params.get('type')??undefined);
  // Keep private title names, list names and search text out of browser history labels.
  const section = settingsSection(params);
  const headings: Record<string,string> = {
    overview:'Overview',
    collection:selectedType?typeNames[selectedType]:'Collection',
    diary:'Diary', lists:'Lists', insights:'My insights', title:'Title details',
    settings:section==='all'?'Settings':panels.find(([id])=>id===section)?.[1]+' settings'
  };
  return Object.hasOwn(headings,view)?headings[view]:'Library';
}

export function serverPageLabel(raw:Record<string,string|string[]|undefined>){
  const params=new URLSearchParams();
  for(const key of ['view','type','panel','trakt']){
    const value=raw[key];
    if(typeof value==='string')params.set(key,value);
  }
  return pageLabelFor(params);
}
