import { backupSchema, encodeRestore, maxBackupFileBytes, type LibraryState } from './model.ts';

export async function reviewBackup(file: Pick<File, 'size' | 'text'>) {
  if (file.size > maxBackupFileBytes) throw new Error('This file exceeds the 64 MB review limit. Keep it for offline recovery.');
  const { state } = backupSchema.parse(JSON.parse(await file.text()));
  await encodeRestore(JSON.stringify({ revision: Number.MAX_SAFE_INTEGER, requestId: crypto.randomUUID(), command: { op: 'restore', state } }));
  return state;
}

export function sharingCounts(state: LibraryState) {
  const items = [...state.records, ...state.events, ...state.lists].filter(item => !item.deletedAt);
  const published = items.filter(item => item.visibility === 'public').length;
  return { published: published + Number(Boolean(state.publishedProfile)), privateCount: items.length - published };
}

export function restoredLibrary(state: LibraryState, publish: boolean) {
  if (publish) return state;
  const copy = structuredClone(state);
  delete copy.overview;
  delete copy.publishedProfile;
  for (const group of [copy.records, copy.events, copy.lists]) {
    for (const item of group) item.visibility = 'private';
  }
  return copy;
}
