import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { userAgent } from 'next/server';
import { configured, readLibraryPage } from '../../../../lib/library/server';
import { catalogAvailability } from '../../../../lib/library/catalog';
import { emptyState } from '../../../../lib/library/model';
import LibraryApp from '../../library/library-app';
import { InstallProvider } from '../../library/installation';
import '../../library/library.css';
export const dynamic = 'force-dynamic';
import {libraryConfig} from '../../../../lib/config';
import {serverPageLabel} from '../../../../lib/library/page-label';
export const viewport: Viewport = {
  width:'device-width', initialScale:1, viewportFit:'cover', themeColor:'#070809',
};
export async function generateMetadata({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}):Promise<Metadata>{
  return {
    title:serverPageLabel(await searchParams)+' · '+libraryConfig.name,robots:{index:false,follow:false},
    appleWebApp:{capable:true,title:'TasteLog',statusBarStyle:'black'},
    icons:{apple:[{url:'/tastelog/apple-touch-icon.png',sizes:'180x180',type:'image/png'}]},
  };
}
export default async function LibraryAdmin() {
  const requestHeaders=await headers();
  // Start with the right shell even on a slow connection. Once hydrated the
  // actual viewport and saved grid/list preference take precedence.
  const initialPhone=requestHeaders.get('sec-ch-ua-mobile')==='?1' ||
    userAgent({headers:requestHeaders}).device.type==='mobile';
  let snapshot = { state: emptyState(), revision: 0, owner: false }, error = '';
  if (configured()) { try { snapshot = (await readLibraryPage()).snapshot; } catch { error = 'The library could not be loaded. Check the database setup and try again.'; } }
  // An anonymous admin request receives the public DTO only, followed by the login form.
  return <InstallProvider enabled={configured()}>
    <LibraryApp key={`${snapshot.owner}:${snapshot.revision}`} initial={snapshot} initialPhone={initialPhone}
      initialDay={new Date().toISOString().slice(0,10)} preview={true} configured={configured()} catalogs={catalogAvailability()} initialError={error} admin />
  </InstallProvider>;
}
