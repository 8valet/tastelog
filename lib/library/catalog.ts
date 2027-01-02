import 'server-only';
import { lookupSteam, type SteamQuery } from './steam';
import { type Work, workSchema, types } from './model';
import { defineCatalog, numericCatalogId } from './catalog-adapters';
import { musicCatalog } from './catalog-music';
import { createBookCatalog } from './catalog-books';
import { LibraryError } from './server';

async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(9000) });
  if (response.status === 429) {
    const raw = response.headers.get('Retry-After')?.trim() ?? '';
    const seconds = /^[0-9]+$/.test(raw) ? Number(raw) :
      raw.endsWith('GMT') ? Math.ceil((Date.parse(raw) - Date.now()) / 1000) : NaN;
    throw new LibraryError('Catalog rate limited.', 429, Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : undefined);
  }
  if (!response.ok) throw new LibraryError('This catalog is temporarily unavailable. Try again or add the title manually.', 502);
  return response.json();
}
const year = (value?: string) => value && /^\d{4}/.test(value) ? Number(value.slice(0, 4)) : null;
type TmdbTitle = { id: number; title?: string; name?: string; original_title?: string; original_name?: string; release_date?: string; first_air_date?: string; poster_path?: string; overview?: string; genre_ids?: number[]; genres?: { id: number; name: string }[]; number_of_episodes?: number; number_of_seasons?: number };
async function tmdb(path: string) { return request(`https://api.themoviedb.org/3/${path}`, { headers: { Authorization: `Bearer ${process.env.TMDB_READ_TOKEN}` } }); }
function tmdbWork(t: TmdbTitle, type: 'movies' | 'tv', genres: { id: number; name: string }[] = []): Work {
  const kind = type === 'movies' ? 'movie' : 'tv';
  return workSchema.parse({ id: `tmdb:${kind}:${t.id}`, type, title: t.title || t.name, aliases: [t.original_title, t.original_name].filter(Boolean), year: year(t.release_date || t.first_air_date),
    poster: t.poster_path ? `https://image.tmdb.org/t/p/w500${t.poster_path}` : '',
    genres: (t.genres || genres.filter(g => t.genre_ids?.includes(g.id))).map(g => g.name), episodes: t.number_of_episodes ?? null, seasons: t.number_of_seasons ?? null,
    summary: t.overview || '', provider: 'tmdb', providerId: String(t.id), sourceUrl: `https://www.themoviedb.org/${kind}/${t.id}` });
}
type MalTitle = { id: number; title: string; main_picture?: { large?: string; medium?: string }; start_date?: string; synopsis?: string; genres?: { name: string }[]; num_episodes?: number; media_type?: string; alternative_titles?: { en?: string; ja?: string; synonyms?: string[] } };
const malFields = 'id,title,main_picture,start_date,synopsis,genres,num_episodes,alternative_titles';
const malMangaFields = 'id,title,main_picture,start_date,synopsis,genres,media_type,alternative_titles';
async function mal(path: string) { return request(`https://api.myanimelist.net/v2/${path}`, { headers: { 'X-MAL-CLIENT-ID': process.env.MAL_CLIENT_ID! } }); }
function malWork(t: MalTitle, type: 'anime' | 'comics' = 'anime'): Work {
  const mediaFormats: Record<string, string> = { manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', oel: 'Comics', light_novel: 'Light Novel', novel: 'Novel', one_shot: 'One Shot', doujinshi: 'Doujinshi' };
  const path = type === 'comics' ? 'manga' : 'anime';
  return workSchema.parse({ id: `mal:${path}:${t.id}`, type, ...(type === 'comics' && t.media_type && mediaFormats[t.media_type] ? { format: mediaFormats[t.media_type] } : {}), title: t.title, aliases: [...new Set([t.alternative_titles?.en, t.alternative_titles?.ja, ...(t.alternative_titles?.synonyms || [])].filter(Boolean))], year: year(t.start_date), poster: t.main_picture?.large || t.main_picture?.medium || '', genres: t.genres?.map(g => g.name) || [],
    episodes: type === 'anime' ? t.num_episodes || null : null, seasons: null, summary: t.synopsis || '', provider: 'mal', providerId: String(t.id), sourceUrl: `https://myanimelist.net/${path}/${t.id}` });
}
type Game = { id: number; name: string; first_release_date?: number; summary?: string; cover?: { image_id: string }; genres?: { name: string }[]; url?: string; alternative_names?: { name: string }[] };
let twitchToken: { value: string; expires: number } | null = null;
// The catalog and wishlist handlers can be bundled separately in one Node worker.
// Keep the rolling IGDB budget shared there. Other workers may still receive 429.
const worker = globalThis as typeof globalThis & { tasteLogIgdbStarts?: number[] };
async function waitForIgdb() {
  const starts = worker.tasteLogIgdbStarts ??= [];
  const deadline = performance.now() + 3000;
  for (;;) {
    const now = performance.now();
    while (starts.length && starts[0] <= now - 1050) starts.shift();
    if (starts.length < 4) {
      starts.push(now);
      return;
    }
    const next = starts[0] + 1050;
    if (next > deadline) throw new LibraryError('Catalog rate limited.', 429);
    await new Promise(resolve => setTimeout(resolve, Math.ceil(next - now)));
  }
}
async function igdb(query: string, endpoint: Parameters<SteamQuery>[0] = 'games') {
  if (!twitchToken || twitchToken.expires < Date.now()) {
    const params = new URLSearchParams({ client_id: process.env.TWITCH_CLIENT_ID!, client_secret: process.env.TWITCH_CLIENT_SECRET!, grant_type: 'client_credentials' });
    const result = await request('https://id.twitch.tv/oauth2/token', { method: 'POST', body: params });
    twitchToken = { value: result.access_token, expires: Date.now() + Math.max(0, result.expires_in - 120) * 1000 };
  }
  await waitForIgdb();
  return request('https://api.igdb.com/v4/' + endpoint, { method: 'POST', headers: { 'Client-ID': process.env.TWITCH_CLIENT_ID!, Authorization: `Bearer ${twitchToken.value}`, 'Content-Type': 'text/plain' }, body: query });
}
const gameFields = 'fields id,name,first_release_date,summary,cover.image_id,genres.name,url,alternative_names.name;';
function gameWork(t: Game): Work {
  return workSchema.parse({ id: `igdb:game:${t.id}`, type: 'games', title: t.name, aliases: t.alternative_names?.map(n => n.name) || [], year: t.first_release_date ? new Date(t.first_release_date * 1000).getUTCFullYear() : null,
    poster: t.cover?.image_id ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${t.cover.image_id}.jpg` : '', genres: t.genres?.map(g => g.name) || [],
    episodes: null, seasons: null, summary: t.summary || '', provider: 'igdb', providerId: String(t.id), sourceUrl: t.url || `https://www.igdb.com/games/${t.id}` });
}
function tmdbCatalog(type: 'movies' | 'tv') {
  const kind = type === 'movies' ? 'movie' : 'tv';
  return defineCatalog({
    type, provider: 'tmdb', prefix: 'tmdb:' + kind + ':', accepts: numericCatalogId,
    available: () => Boolean(process.env.TMDB_READ_TOKEN),
    async search(query) {
      const [results, genres] = await Promise.all([
        tmdb(`search/${kind}?query=${encodeURIComponent(query)}&include_adult=false`), tmdb(`genre/${kind}/list`),
      ]);
      return (results.results as TmdbTitle[]).slice(0, 20).map(t => tmdbWork(t, type, genres.genres));
    },
    details: async id => tmdbWork(await tmdb(`${kind}/${id}`), type),
  });
}

function malCatalog(type: 'anime' | 'comics') {
  const endpoint = type === 'comics' ? 'manga' : 'anime';
  const fields = type === 'comics' ? malMangaFields : malFields;
  return defineCatalog({
    type, provider: 'mal', prefix: 'mal:' + endpoint + ':', accepts: numericCatalogId,
    available: () => Boolean(process.env.MAL_CLIENT_ID),
    async search(query) {
      const result = await mal(`${endpoint}?q=${encodeURIComponent(query)}&limit=20&fields=${fields}`);
      return (result.data as { node: MalTitle }[]).slice(0, 20).map(t => malWork(t.node, type));
    },
    details: async id => malWork(await mal(`${endpoint}/${id}?fields=${fields}`), type),
  });
}

const catalogs = {
  music: musicCatalog,
  books: createBookCatalog(()=>process.env.OPEN_LIBRARY_CONTACT?.trim() ?? ''),
  movies: tmdbCatalog('movies'), tv: tmdbCatalog('tv'),
  anime: malCatalog('anime'), comics: malCatalog('comics'),
  games: defineCatalog({
    type: 'games', provider: 'igdb', prefix: 'igdb:game:', accepts: numericCatalogId,
    available: () => Boolean(process.env.TWITCH_CLIENT_ID && process.env.TWITCH_CLIENT_SECRET),
    async search(query) {
      const result = await igdb(`${gameFields} search ${JSON.stringify(query)}; limit 20;`);
      return (result as Game[]).slice(0, 20).map(gameWork);
    },
    async details(id) {
      const results = await igdb(`${gameFields} where id = ${id}; limit 1;`);
      if (!results[0]) throw new LibraryError('That catalog title was not found.', 404);
      return gameWork(results[0]);
    },
  }),
} satisfies Record<Work['type'], { available: () => boolean }>;

export function catalogAvailability() {
  return Object.fromEntries(types.map(type => [type, catalogs[type].available()])) as Record<Work['type'], boolean>;
}
// A bibliographic match is not a usable Work until the owner chooses a format.
export async function bookEditions(f:{id?:string;q?:string}) {
  if (!catalogs.books.available()) throw new LibraryError('Book lookup is disabled.',503);
  try {
    return f.id ? [await catalogs.books.details(f.id)] : await catalogs.books.search(f.q!);
  } catch { throw new LibraryError('Could not load editions. Keep your entry or try again later.',502); }
}
export async function searchCatalog(type: Exclude<Work['type'],'books'|'music'>, query: string):Promise<Work[]> {
  if (!catalogs[type].available()) throw new LibraryError('This catalog is not connected yet. You can still add a title manually.', 503);
  try {
    return await catalogs[type].search(query);
  } catch (error) { if (error instanceof LibraryError) throw error; throw new LibraryError('The catalog could not be searched. Try again or add the title manually.', 502); }
}
export async function catalogDetails(type: Exclude<Work['type'],'books'|'music'>, providerId: string):Promise<Work> {
  if ((type==='movies'||type==='tv') && /^tt\d{7,10}$/.test(providerId)){
    if(!catalogs[type].available())throw new LibraryError('TMDB is not connected.',503);
    const result=await tmdb('find/'+providerId+'?external_source=imdb_id');
    const rows=result[type==='movies'?'movie_results':'tv_results'];
    if(!Array.isArray(rows)||rows.length!==1||!Number.isSafeInteger(rows[0]?.id)||rows[0].id<=0)
      throw new LibraryError('No unique catalog match. Enter the title manually.',404);
    const work=tmdbWork(rows[0],type);
    return {...work,sourceUrl:'https://www.imdb.com/title/'+providerId+'/'};
  }
  const catalog = catalogs[type];
  if (!catalog.accepts(providerId)) throw new LibraryError('Choose a valid catalog title.');
  if (!catalog.available()) throw new LibraryError('This catalog is not connected.', 503);
  try {
    return await catalog.details(providerId);
  } catch (error) { if (error instanceof LibraryError) throw error; throw new LibraryError('Title details could not be loaded. Try again.', 502); }
}

export async function resolveSteamApps(appIds: number[]) {
  if (!catalogAvailability().games) throw new LibraryError('Configure IGDB before importing.', 503);
  try {
    return await lookupSteam(appIds, (endpoint, query) => igdb(query, endpoint), row => gameWork(row as Game));
  } catch (error) {
    if (error instanceof LibraryError && error.status === 429) throw error;
    throw new LibraryError('Steam catalog matching is unavailable.', 503);
  }
}
