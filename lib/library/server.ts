import 'server-only';
import { secureLibraryCookie, trialCookieOptions } from './session-cookie';
import { collectionStatus } from './media';
import { starterCategories } from './preferences';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { applyCommand, emptyState, publishState, stateSchema, writeSchema, type Filters, type Work, type LibraryRecord } from './model';

export class LibraryError extends Error {
  constructor(message: string, public status = 400, public retryAfter?: number) { super(message); }
}
export function configured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY && /^[0-9a-f-]{36}$/i.test(process.env.LIBRARY_OWNER_ID ?? ''));
}
export async function libraryClient() {
  if (!configured()) throw new LibraryError('The library database is not connected yet.', 503);
  const jar = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: trialCookieOptions(),
    cookies: {
      getAll: () => jar.getAll(),
      setAll: values => { try { for (const { name, value, options } of values) jar.set(name, value, { ...options, sameSite: 'lax', secure: secureLibraryCookie() }); } catch { /* Server Components are read-only; proxy refreshes cookies. */ } },
    },
    global: { fetch: (url, options) => fetch(url, { ...options, cache: 'no-store', signal: options?.signal ?? AbortSignal.timeout(12000) }) },
  });
}
export async function ownerSession(required = false) {
  const client = await libraryClient();
  const { data, error } = await client.auth.getUser();
  const owner = !error && data.user?.id === process.env.LIBRARY_OWNER_ID;
  if (required && !owner) throw new LibraryError('Sign in as the library owner to continue.', 401);
  return { client, owner: Boolean(owner) };
}
// A preview can only narrow a read. Scope is selected before querying any
// document, including the first server-rendered collection page.
async function readSession(visitor: boolean) {
  return visitor ? { client: await libraryClient(), owner: false } : ownerSession();
}
function newOwnerLibrary(): ReturnType<typeof emptyState> {
  return { ...emptyState(), preferences: { visibleTypes: [...starterCategories] } };
}

export async function readLibrary(required = false, visitor = false) {
  const { client, owner } = required ? await ownerSession(true) : await readSession(visitor);
  const table = owner ? 'library_state' : 'library_public';
  const { data, error } = await client.from(table).select('document,revision').eq('owner_id', process.env.LIBRARY_OWNER_ID!).maybeSingle();
  if (error) throw new LibraryError('The library could not be loaded. Check the database setup and try again.', 503);
  return { state: data ? stateSchema.parse(data.document) : owner ? newOwnerLibrary() : emptyState(), revision: owner ? Number(data?.revision ?? 0) : 0, owner };
}

type BrowsePage = { works: Work[]; total: number; page: number; pages: number; genres: [string, number][]; years: number[] };
type Preview = { state: ReturnType<typeof emptyState>; revision: number; owner: boolean };
function indexFailure() {
  return new LibraryError('The indexed library read model is unavailable. Apply the indexed-read-model database migration first.', 503);
}
/**
 * The initial page never reads library_state.document or library_public.document.
 * Read-model rows are maintained transactionally by library_save triggers.
 */
export async function readLibraryPage(filters: Filters = {}, includeBrowse = false, visitor = false): Promise<{ snapshot: Preview; initialBrowse?: BrowsePage }> {
  const { client, owner } = await readSession(visitor);
  const scope = owner ? 'owner' : 'public';
  const browseFilters = { ...filters, status: collectionStatus(filters, owner) };
  const common = { p_owner: process.env.LIBRARY_OWNER_ID!, p_scope: scope };
  const [preview, browsing] = await Promise.all([
    client.rpc('library_read_preview', common),
    includeBrowse ? client.rpc('library_browse_index', { ...common, p_filters: browseFilters }) : Promise.resolve(null),
  ]);
  if (preview.error || (browsing && browsing.error)) throw indexFailure();
  const snapshot: Preview = {
    state: owner && !preview.data?.revision
      ? newOwnerLibrary()
      : preview.data?.state ? stateSchema.parse(preview.data.state) : emptyState(),
    revision: owner ? Number(preview.data?.revision ?? 0) : 0,
    owner,
  };
  const initialBrowse = browsing ? browsing.data as BrowsePage : undefined;
  return { snapshot, initialBrowse };
}

export async function readIndexedBrowse(filters: Filters, visitor = false): Promise<BrowsePage> {
  const { client, owner } = await readSession(visitor);
  const { data, error } = await client.rpc('library_browse_index', {
    p_owner: process.env.LIBRARY_OWNER_ID!,
    p_scope: owner ? 'owner' : 'public',
    p_filters: { ...filters, status: collectionStatus(filters, owner) },
  });
  if (error || !data || !Array.isArray(data.works)) throw indexFailure();
  return data as BrowsePage;
}

export async function readIndexedWork(workId: string, visitor = false): Promise<{ work: Work; record: LibraryRecord | null } | null> {
  const { client, owner } = await readSession(visitor);
  const { data, error } = await client.from('library_read_works').select('work,record')
    .eq('owner_id', process.env.LIBRARY_OWNER_ID!)
    .eq('scope', owner ? 'owner' : 'public')
    .eq('work_id', workId)
    .maybeSingle();
  if (error) throw indexFailure();
  return data ? { work: data.work as Work, record: data.record as LibraryRecord | null } : null;
}

export async function writeLibrary(raw: unknown, trakt?: { generation: string; lease: string }) {
  const input = writeSchema.parse(raw);
  const { client } = await ownerSession(true);
  const { data, error } = await client.from('library_state').select('document,revision').eq('owner_id', process.env.LIBRARY_OWNER_ID!).maybeSingle();
  if (error) throw new LibraryError('Your library could not be loaded. Your changes have not been saved.', 503);
  const previous = data ? stateSchema.parse(data.document) : newOwnerLibrary();
  const revision = Number(data?.revision ?? 0);
  if (previous.applied.includes(input.requestId)) return { state: previous, revision, owner: true };
  if (input.revision !== revision) throw new LibraryError('Your library changed on another device. Refresh the library, then retry; your draft is still here.', 409);
  const state = applyCommand(previous, input.command, input.requestId);
  const saved = await client.rpc(trakt ? 'library_trakt_save' : 'library_save', { expected_revision: revision, next_document: state, public_document: publishState(state), ...(trakt ? { expected_generation: trakt.generation, expected_lease: trakt.lease } : {}) });
  if (saved.error) {
    if (saved.error.code === '40001') throw new LibraryError('Your library changed on another device. Refresh and retry; your draft is still here.', 409);
    throw new LibraryError('Saving failed. Your input is still here; check your connection and try again.', 503);
  }
  return { state, revision: Number(saved.data), owner: true };
}
