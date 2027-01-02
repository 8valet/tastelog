import type { NextRequest } from 'next/server';
import { ownerSession } from '../../../../lib/library/server';
import { failure, json } from '../../../../lib/library/http';
import { musicCatalog, MusicBusy, musicQuery } from '../../../../lib/library/catalog-music';

export async function GET(request:NextRequest) {
  try {
    await ownerSession(true);
    if (!musicCatalog.available()) return json({error:'MusicBrainz is disabled.'},503);
    const query=musicQuery.parse(Object.fromEntries(request.nextUrl.searchParams));
    try { return json({matches:await musicCatalog.search(query)}); }
    catch(error) {
      return error instanceof MusicBusy ? json({error:error.message},429)
        : json({error:'MusicBrainz is unavailable. Try again later or continue manually.'},502);
    }
  } catch(error) { return failure(error); }
}
