import {publicCounts} from './memories.ts';
import type { LibraryState } from './model.ts';
import { profileFields, type Published } from './preferences.ts';

export function eligibleTitles(state: LibraryState, listId?: string) {
  const records = new Set(state.records.filter(r => !r.deletedAt && r.visibility === 'public'
    && (listId || r.status === 'active')).map(r => r.workId));
  if (!listId) return records;
  const list = state.lists.find(l => l.id === listId && !l.deletedAt && l.visibility === 'public');
  return new Set(list?.workIds.filter(id => records.has(id)));
}

// Prune in the owner document on every write. Filtering only at render time
// would silently restore a revoked pin if an item were made public again.
export function currentProfile(state: LibraryState, profile: Published): Published {
  const result: Published = profileFields(profile);
  if(profile.recap){
    const card=profile.recap;
    const preview=publicCounts(state,card.period,card.categories);
    if(preview && preview.titles===card.titles && preview.entries===card.entries)result.recap=preview;
  }
  if(profile.defining?.length){
    const shared=new Set(state.records.filter(r=>!r.deletedAt&&r.visibility==='public').map(r=>r.workId));
    const defining=profile.defining.filter(id=>shared.has(id));
    if(defining.length)result.defining=defining;
  }
  if (profile.featured) {
    const { listId, caption, workIds } = profile.featured;
    const eligible = eligibleTitles(state, listId);
    const ids = workIds.filter(id => eligible.has(id));
    if (ids.length) result.featured = { listId, caption, workIds: ids };
  }
  if (profile.rightNow?.length) {
    const active = eligibleTitles(state);
    const ids = profile.rightNow.filter(id => active.has(id));
    if (ids.length) result.rightNow = ids;
  }
  return result;
}
