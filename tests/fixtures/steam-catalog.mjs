// Loaded only by the test server's child processes. Never use real provider keys.
const original = globalThis.fetch;
const starts = [];
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname === 'id.twitch.tv') return Response.json({access_token:'synthetic',expires_in:300});
  if (url.hostname !== 'api.igdb.com') return original(input,init);
  const now = performance.now();
  while (starts.length && starts[0] <= now - 1000) starts.shift();
  if (starts.length >= 4) return new Response(null, {status:429});
  starts.push(now);
  const query = input instanceof Request ? await input.text() : String(init?.body);
  const ids = [620,50001,50002,60001,60002,60004,60005].filter(n => new RegExp(`\\b${n}\\b`).test(query));
  if (ids.includes(60004)) return new Response('private fixture error', {status:429,headers:{'Retry-After':'83'}});
  if (ids.includes(60005)) return new Response('private fixture error', {status:503});
  switch(url.pathname) {
    case '/v4/external_game_sources': return Response.json([{id:72,name:'Steam'}]);
    case '/v4/external_games': return Response.json(ids.flatMap(n => {
      const games = n===620 || n===60001 ? [50001] : n===60002 ? [50001,50002] : [n];
      return games.map(game => ({game,external_game_source:72,uid:String(n)}));
    }));
    case '/v4/games': return Response.json(ids.map(id => ({id,name:'Synthetic Garden '+id,game_type:{type:'Main Game'}})));
    default: throw Error('Unexpected catalog request');
  }
};
