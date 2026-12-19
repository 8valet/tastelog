import type { NextRequest } from 'next/server';
import { resolveSteamApps } from '../../../../../lib/library/catalog';
import { body, failure, json } from '../../../../../lib/library/http';
import { LibraryError, readLibrary, writeLibrary } from '../../../../../lib/library/server';
import { planWishlist, wishlistInput } from '../../../../../lib/library/steam';

let requests: number[] = [];
export async function POST(request: NextRequest) {
  try {
    const input = wishlistInput.parse(await body(request, 32768));
    const { state, revision } = await readLibrary(true);
    const requestId = input.action === 'apply' ? 'steam:' + input.requestId : '';
    if (input.action === 'apply') {
      if (state.applied.includes(requestId)) return json({revision, applied:true, replayed:true});
      if (input.revision !== revision) throw new LibraryError('Refresh the Steam preview.', 409);
    }
    const now = Date.now();
    requests = requests.filter(t => t > now - 60000);
    if (requests.length >= 40) throw new LibraryError('Pause and retry the wishlist.', 429);
    requests.push(now);
    const matches = await resolveSteamApps(input.action === 'preview' ? input.appIds : input.items.map(i => i.appId));
    const items = planWishlist(state, matches);
    if (input.action === 'preview') return json({revision, items});
    if (items.some((item, i) => item.outcome !== 'new' || item.workId !== input.items[i].workId))
      throw new LibraryError('A wishlist match changed. Refresh the preview.', 409);
    if (Math.max(state.works.length, state.records.length) + items.length > 5000)
      return json({code:'capacity', error:'Library capacity exceeded.'}, 422);
    const command = { op:'steam-wishlist-add', works:matches.map(m => m.work) };
    const saved = await writeLibrary({revision, requestId, command});
    return json({revision:saved.revision, applied:true, replayed:false});
  } catch (err) {
    const response = failure(err);
    if (response.status === 429) response.headers.set('Retry-After', '60');
    return response;
  }
}
