// Synthetic data for the disposable PGlite launcher only. Never read a configured server.
import { applyCommand, emptyState, publishState } from '../../lib/library/model.ts';
import { sections } from '../../lib/library/preferences.ts';
import { ownerId } from './library-db.mjs';

const titles = {
  movies: ['Lower Tide', 'Winter Orchard', 'Glass Harbor', 'Salt & Silver', 'A Night in June', 'The Paper Observatory', 'Mothlight', 'Midnight Ferry'],
  tv: ['Night Platform', 'Rooftop Radio', 'High Season', 'After the Fog', 'The Old Lighthouse', 'Field Notes'],
  anime: ['Glass Lantern', 'Paper Skies', 'A Cloud Above', 'Honey & Rain', 'Loop Line', 'Blue Orchard'],
  games: ['Copper Coast', 'Lost Aurora', 'Sunken Atlas', 'Relay Zero', 'Orbit Couriers', 'Castle Below'],
  books: ['The Green Gate', 'Windswept', 'Lemon Grove', 'Atlas of Small Hours', 'South Window', 'Notes from the Sea'],
  music: ['Quiet Satellites', 'Sound of Slate', 'Late Checkout', 'After Eight', 'Soft Signal', 'Blue Static'],
  comics: ['Paper Forest', 'Silver Ink', 'Cinder City', 'Stone Garden', 'Streetlights', 'Summer Shift'],
};
const creators = {
  books: ['Lena Lake', 'Cora Vale', 'Amal West', 'Sora Gray', 'Jade Rio', 'Ira Bloom'],
  music: ['Moon Library', 'Low Branch', 'Glass Lines', 'Fern Studio', 'Autumn Radio', 'Oak Lane'],
};
const genres = ['Adventure', 'Drama', 'Mystery', 'Comedy', 'Fantasy', 'Slice of life'];

export async function seedTrial(db) {
  const now = Date.now();
  const daysAgo = days => new Date(now - days * 86_400_000).toISOString();
  let state = emptyState();
  let sequence = 0;
  function add(command) {
    sequence++;
    state = applyCommand(state, command, 'trial-' + sequence, new Date(now - 60_000 + sequence).toISOString());
  }
  add({op: 'workspace', visibleTypes: Object.keys(titles), sections: [...sections]});
  for (const [type, names] of Object.entries(titles)) {
    const rows = names.map((title, i) => {
      const completed = i % 2 === 1;
      const active = i === 2 && ['tv', 'anime', 'games', 'comics'].includes(type);
      return {
        type, title, creator: creators[type]?.[i] ?? '', year: 2018 + i,
        status: completed ? 'completed' : active ? 'active' : 'backlog',
        progress: active && type !== 'games' ? 3 : 0,
        rating: completed ? 3.5 + (i % 4) / 2 : null, review: '',
        date: completed && ['movies', 'books'].includes(type)
          ? daysAgo(i + Number(type === 'books')).slice(0, 10) : null,
      };
    });
    add({op: 'transfer', rows});
  }
  state.works.forEach((work, i) => {
    work.genres = [genres[i % genres.length], genres[(i + 3) % genres.length]];
  });
  const favorites = {};
  for (const [type, names] of Object.entries(titles)) {
    const workId = state.works.find(work => work.type === type && work.title === names[1]).id;
    favorites[type] = workId;
    add({op: 'edit', workId, patch: {favorite: 1}});
  }
  const {movies, anime, games, books, music} = favorites;
  add({op: 'identity', defining: [movies, anime, games, books, music], targets: []});
  add({
    op: 'list', list: {
      id: 'list:tides', name: 'The coast at night', description: 'Small towns, big waves and mysteries after dark.',
      workIds: state.works.filter(work => /Tide|Harbor|Ferry|Lighthouse|Coast|Sea/.test(work.title)).map(work => work.id),
      visibility: 'private',
    },
  });
  const visitor = publishState(state);
  if (visitor.works.length) throw new Error('Trial samples must remain private.');
  await db.transaction(async tx => {
    await tx.exec('set local role authenticated');
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [ownerId]);
    await tx.query('select public.library_save(0, $1, $2)', [state, visitor]);
  });
}
