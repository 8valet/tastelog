// Storage IDs and status tokens are permanent. Labels are presentation only.
export const statuses = ['backlog', 'wishlist', 'active', 'completed', 'paused', 'dropped'] as const;
export type Status = typeof statuses[number];
type Labels = Record<Status, string>;
type Medium = {
  name: string;
  group: 'Watch' | 'Play' | 'Read' | 'Listen';
  // Preserve existing cross-catalog repair suggestions independently of navigation.
  duplicateGroup: string;
  cover: { width: number; height: number; natural: boolean };
  labels: Labels;
  continueAction: { kind: 'log' | 'complete'; label: string };
  eventKind: 'watch' | 'completion' | 'listen';
  diaryVerb: string;
  log: string;
  logAgain: string;
  plan: string;
  mark: string;
  episodic: boolean;
  metric: string;
  unit: string;
  overviewOrder: number;
  hideEmpty: boolean;
  catalog: string;
};

const common = { wishlist: 'Wishlist', paused: 'Paused', dropped: 'Dropped' };
const portrait = { width: 200, height: 300, natural: false };
const screen = {
  group: 'Watch', duplicateGroup: 'screen', cover: portrait, catalog: 'TMDB', hideEmpty: false,
  labels: { ...common, backlog: 'Plan to watch', active: 'Watching', completed: 'Watched' },
  eventKind: 'watch', diaryVerb: 'Watched', log: 'Log a watch', logAgain: 'Log a watch / rewatch',
  plan: 'Plan to watch', mark: 'Mark Watched', episodic: true, unit: 'title',
  continueAction: { kind: 'complete', label: 'Mark Watched' },
} as const;

export const mediaByType = {
  movies: { ...screen, name: 'Movies', metric: 'movies', overviewOrder: 0, episodic: false,
    continueAction: { kind: 'log', label: screen.log } },
  tv: { ...screen, name: 'TV shows', metric: 'tv shows', overviewOrder: 4, hideEmpty: true },
  anime: { ...screen, name: 'Anime', metric: 'anime titles', overviewOrder: 1,
    catalog: 'MyAnimeList', cover: { ...portrait, natural: true } },
  games: {
    name: 'Games', group: 'Play', duplicateGroup: 'game', catalog: 'IGDB', metric: 'games', unit: 'game', episodic: false,
    cover: { width: 264, height: 352, natural: false }, overviewOrder: 2, hideEmpty: false,
    labels: { ...common, backlog: 'Backlog', active: 'Playing', completed: 'Played' },
    continueAction: { kind: 'log', label: 'Log finish' },
    eventKind: 'completion', diaryVerb: 'Finished', log: 'Log a finish', logAgain: 'Log a finish / replay',
    plan: 'Plan to play', mark: 'Mark finished',
  },
  comics: {
    name: 'Manga & Comics', group: 'Read', duplicateGroup: 'screen', catalog: 'MyAnimeList', metric: 'manga & comics',
    unit: 'title', episodic: false, cover: portrait, overviewOrder: 3, hideEmpty: false,
    labels: { ...common, backlog: 'Plan to read', active: 'Reading', completed: 'Read' },
    continueAction: { kind: 'complete', label: 'Mark Read' },
    eventKind: 'completion', diaryVerb: 'Read', log: 'Log a read', logAgain: 'Log a read / reread',
    plan: 'Plan to read', mark: 'Mark Read',
  },
  books: {
    name:'Books', group:'Read', duplicateGroup:'book', catalog:'Open Library', metric:'books',
    unit:'edition', episodic:false, cover:portrait, overviewOrder:5, hideEmpty:true,
    labels:{ ...common, backlog:'Plan to read', active:'Reading', completed:'Read' },
    continueAction:{kind:'log',label:'Log a read'}, eventKind:'completion', diaryVerb:'Read',
    log:'Log a read', logAgain:'Log a read / reread', plan:'Plan to read', mark:'Mark Read',
  },
  music: {
    name:'Music', group:'Listen', duplicateGroup:'music', catalog:'MusicBrainz', metric:'music items',
    unit:'item', episodic:false, cover:{width:300,height:300,natural:false}, overviewOrder:6, hideEmpty:true,
    labels:{ ...common, backlog:'Plan to listen', active:'Listening', completed:'Listened' },
    continueAction:{kind:'log',label:'Log a listen'}, eventKind:'listen', diaryVerb:'Listened',
    log:'Log a listen', logAgain:'Log a listen', plan:'Plan to listen', mark:'Mark Listened',
  },
} as const satisfies Record<string, Medium>;

export type MediaType = keyof typeof mediaByType;
export const types = Object.keys(mediaByType) as MediaType[];
export const typeNames = Object.fromEntries(types.map(t => [t, mediaByType[t].name])) as Record<MediaType, string>;
export const overviewTypes = [...types].sort((a, b) => mediaByType[a].overviewOrder - mediaByType[b].overviewOrder);

export function mediaType(value?: string) {
  return types.find(t => t === value);
}
const allLabels: Labels = { ...common, backlog: 'Backlog', active: 'In progress', completed: 'Finished' };
export function statusesFor(value?: string): [Status, string][] {
  const type = mediaType(value);
  const labels = type ? mediaByType[type].labels : allLabels;
  return statuses.map(key => [key, labels[key]]);
}
export function statusFilterOptions(value?: string): [Status, string][] {
  const options = new Map(statusesFor(value));
  const order: Status[] = ['completed', 'active', 'backlog', 'wishlist', 'paused', 'dropped'];
  return order.map(key => [key, options.get(key)!]);
}
export function collectionStatus(filters: { status?: string; list?: string; type?: string }, owner: boolean) {
  return filters.status || (filters.list || !owner || filters.type==='music' ? 'all' : 'completed');
}
export function addActions(type: MediaType): [string, string][] {
  const media = mediaByType[type];
  return [['backlog', media.plan], ['wishlist', 'Add to wishlist'], ['active', 'Start ' + media.labels.active.toLowerCase()],
    ['completed', media.mark + ' · date unknown'], ['log', media.logAgain]];
}
