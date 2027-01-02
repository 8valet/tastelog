import { cache } from 'react';
import {serverPageLabel} from '../../../lib/library/page-label';
import { libraryConfig } from '../../../lib/config';
import type { Metadata } from 'next';
import { configured, readLibraryPage } from '../../../lib/library/server';
import { catalogAvailability } from '../../../lib/library/catalog';
import { emptyState } from '../../../lib/library/model';
import LibraryApp from './library-app';
import './library.css';
export const dynamic = 'force-dynamic';
type LibraryPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };
// One request-local indexed read for the page and its social tags.
const loadPage = cache(async (key: string) => {
  let snapshot = { state: emptyState(), revision: 0, owner: false }, error = '';
  let initialBrowse;
  const raw = JSON.parse(key) as Awaited<LibraryPageProps['searchParams']>;
  const visitorPreview = [raw.preview].flat().includes('visitor');
  const filters = Object.fromEntries(Object.entries(raw).filter(([, value]) => typeof value === 'string')) as Record<string, string>;
  if (configured()) {
    try {
      const loaded = await readLibraryPage(filters, filters.view === 'collection', visitorPreview);
      snapshot = loaded.snapshot;
      initialBrowse = loaded.initialBrowse;
    } catch { error = 'The library could not be loaded. Please try again shortly.'; }
  }
  return { snapshot, initialBrowse, visitorPreview, error };
});

export async function generateMetadata({ searchParams }: LibraryPageProps): Promise<Metadata> {
  const { snapshot } = await loadPage(JSON.stringify(await searchParams));
  // Even owner sessions use only the explicitly published snapshot for metadata.
  const title = snapshot.state.publishedProfile?.name ?? libraryConfig.name;
  const description = snapshot.state.publishedProfile?.bio || libraryConfig.description;
  const section=serverPageLabel(await searchParams);
  return { title:section==='Overview'?title:section+' · '+title, description, robots: { index: false, follow: false }, openGraph: { title, description, type: 'website' } };
}

export default async function LibraryPage({ searchParams }: LibraryPageProps) {
  const { snapshot, initialBrowse, visitorPreview, error } = await loadPage(JSON.stringify(await searchParams));
  return <LibraryApp initialDay={new Date().toISOString().slice(0,10)} visitorPreview={visitorPreview} key={`${visitorPreview}:${snapshot.owner}:${snapshot.revision}`} initial={snapshot} initialBrowse={initialBrowse} preview={true} configured={configured()} catalogs={catalogAvailability()} initialError={error} />;
}
