import type { LibraryState, Work } from './model.ts';

export function plannedTitles(state: LibraryState, categories: readonly Work['type'][]): Work[] {
  const visible = state.preferences?.visibleTypes;
  const selected = new Set(categories.filter(t => !visible || visible.includes(t)));
  const planned = new Set(state.records.filter(record => !record.deletedAt && record.status === 'backlog').map(record => record.workId));
  return state.works.filter(work => selected.has(work.type) && work.music?.kind !== 'artist' && planned.has(work.id));
}

export function pickTitle(candidates: readonly Work[], random: () => number = Math.random): Work | null {
  return candidates.length ? candidates[Math.floor(random() * candidates.length)] : null;
}
