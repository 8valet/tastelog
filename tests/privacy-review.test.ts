import assert from 'node:assert/strict';
import { test } from 'node:test';
import { duplicateCandidates } from '../lib/library/discovery.ts';
import { applyCommand, emptyState, publishState, type Work } from '../lib/library/model.ts';
import { matchesTitle } from '../lib/library/text.ts';

const stamp = '2026-01-01T00:00:00.000Z';
const movie = (id: string): Work => ({
  id, type: 'movies', title: 'The Lantern Ferry', year: 2025, genres: [],
  episodes: null, seasons: null, summary: '', poster: '', sourceUrl: '',
  provider: 'manual', providerId: '',
});

for (const reference of ['list', 'diary'] as const) {
  test(`matching a private draft to a public ${reference} title keeps its old names private`, () => {
    const source: Work = { ...movie('manual:draft'), title: 'Private draft', aliases: ['Private alternate'] };
    const target: Work = {
      ...movie('tmdb:movie:222'), provider: 'tmdb', providerId: '222', aliases: ['The Evening Ferry'],
    };
    let state = applyCommand(emptyState(), { op: 'save', work: source, patch: { notes: 'Private note' } }, 'draft', stamp);
    state = applyCommand(state, { op: 'save', work: target, patch: {} }, 'catalog', stamp);
    state = applyCommand(state, reference === 'list' ? {
      op: 'list', list: { id: 'list:one', name: 'Cinema', description: '', visibility: 'public', workIds: [target.id] },
    } : {
      op: 'log', work: target, updateRating: false, collectionEffect: 'unchanged',
      event: { id: 'event:one', workId: target.id, kind: 'watch', date: '2025-12-31', review: 'Lovely',
        rating: null, spoiler: false, visibility: 'public', season: 1, episodeFrom: null, episodeTo: null },
    }, 'publish', stamp);
    const before = publishState(state);
    assert.deepEqual(before.works.map(w => w.id), [target.id]);
    assert.deepEqual(before.records, []);

    const merged = applyCommand(state, {
      op: 'reconcile', sourceId: source.id, work: target, recordFrom: 'target',
    }, 'match', stamp);
    const visitor = publishState(merged);
    assert.deepEqual(visitor.works.map(w => w.id), [target.id]);
    assert.deepEqual(visitor.records, []);
    assert.ok(matchesTitle(visitor.works[0], 'The Evening Ferry'));
    assert.doesNotMatch(JSON.stringify(visitor), /Private draft|Private alternate|Private note/);
    assert.equal(matchesTitle(visitor.works[0], 'Private'), false);
  });
}

test('duplicate review bounds 100 same-name movies to at most 100 unique suggestions', () => {
  const state = emptyState();
  for (let i = 0; i < 100; i++) {
    const work = movie('manual:' + i);
    state.works.push(work);
    state.records.push({
      workId: work.id, status: 'backlog', visibility: 'private', notes: '', hours: null,
      episodes: 0, season: 1, platform: '', rating: null, favorite: null,
      addedAt: stamp, updatedAt: stamp, deletedAt: null,
    });
  }
  const pairs = duplicateCandidates(state);
  assert.ok(pairs.length > 0 && pairs.length <= 100, `Received ${pairs.length} suggestions`);
  const keys = pairs.map(([a, b]) => {
    assert.notEqual(a.id, b.id);
    return [a.id, b.id].sort().join('|');
  });
  assert.equal(new Set(keys).size, pairs.length);
});
