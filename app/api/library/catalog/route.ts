import { NextRequest } from 'next/server';
import { z } from 'zod';
import { bookEditions, catalogAvailability, catalogDetails, resolveSteamApps, searchCatalog } from '../../../../lib/library/catalog';
import { ownerSession, LibraryError } from '../../../../lib/library/server';
import { failure, json } from '../../../../lib/library/http';
import { types } from '../../../../lib/library/model';
const input = z.object({
  type: z.enum(types), q: z.string().trim().min(2).max(200).optional(), id: z.string().min(1).max(100).optional(),
}).strict().refine(v => Boolean(v.q) !== Boolean(v.id), 'Choose a catalog ID or a search term.');
const steamInput = z.object({
  type: z.literal('games'),
  steamAppId: z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(z.number().max(4294967295)),
}).strict();
let requests: number[] = [];
export async function GET(request: NextRequest) {
  try {
    await ownerSession(true);
    requests = requests.filter(t => t > Date.now() - 60000);
    if (requests.length >= 40) throw new LibraryError('Please wait a moment before searching again.', 429);
    requests.push(Date.now());
    const params = request.nextUrl.searchParams;
    if (params.has('steamAppId')) {
      if (params.getAll('steamAppId').length !== 1) throw new LibraryError('Choose one Steam game.', 400);
      const { steamAppId } = steamInput.parse(Object.fromEntries(params));
      // An installation without IGDB can still accept explicit manual entries.
      if (!catalogAvailability().games) return json({ appId: steamAppId, result: 'unconfigured' });
      const [match] = await resolveSteamApps([steamAppId]);
      if (match.work) return json({ ...match, result: 'matched' });
      return json({ ...match, result: match.missing ? 'missing' : 'review' });
    }
    if (new Set(params.keys()).size !== params.size) throw new LibraryError('Use one value per catalog parameter.');
    const f = input.parse(Object.fromEntries(params));
    if (f.type === 'music') throw new LibraryError('Use the music metadata search.', 400);
    if (f.type === 'books') return json({ editions:await bookEditions(f) });
    return json(f.id ? { work: await catalogDetails(f.type, f.id) } : { works: await searchCatalog(f.type, f.q!) });
  } catch (error) { return failure(error); }
}
