const supported=/^https:\/\/(?:(?:www\.)?themoviedb\.org\/(movie|tv)\/[1-9]\d{0,9}(?:-[\w-]+)?|myanimelist\.net\/(anime|manga)\/[1-9]\d{0,9}(?:\/[\w-]+)?|openlibrary\.org\/books\/OL\d{1,14}M|musicbrainz\.org\/(release|recording|release-group|artist)\/[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12})\/?$/i;
function stremioPage(value){
  const parts=/^https:\/\/web\.stremio\.com\/#\/detail\/(movie|series)\/([^/?#\s]+)(?:\/([^/?#\s]+))?\/?$/.exec(value);
  if(!parts)return false;
  const id=decodeURIComponent(parts[2]);
  if(!/^tt\d{7,10}$/.test(id) && !(parts[1]==='movie'?/^tmdb:movie:[1-9]\d{0,9}$/:/^(?:tmdb:tv|mal):[1-9]\d{0,9}$/).test(id))return false;
  if(!parts[3])return true;
  const video=decodeURIComponent(parts[3]);
  if(video===id)return true;
  const ep=/^:([1-9]\d{0,4}):([1-9]\d{0,5})$/.exec(video.slice(id.length));
  return parts[1]==='series'&&video.startsWith(id)&&ep&&Number(ep[1])<=10000&&Number(ep[2])<=100000;
}
export function preview(origin,pageUrl){
  if(typeof origin!=='string'||!/^https?:\/\/[a-zA-Z0-9.-]+(?::\d{1,5})?\/?$/.test(origin))throw Error('Enter only the origin of your TasteLog installation.');
  const url=new URL(origin);
  if(url.protocol!=='https:'&&url.hostname!=='localhost')throw Error('Use HTTPS outside localhost.');
  if(typeof pageUrl!=='string'||pageUrl.length>1500||(!supported.test(pageUrl)&&!stremioPage(pageUrl))||/[\r\n]/.test(pageUrl))
    throw Error('Open a direct Stremio Web, TMDB, MyAnimeList, MusicBrainz or Open Library detail page without tracking parameters.');
  url.pathname='/admin/library';
  url.searchParams.set('quickAdd',pageUrl);
  return url.href;
}
