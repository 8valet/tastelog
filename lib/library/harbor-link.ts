// Dependency-free so the optional Harbor receiver can use the same wire format.
export type HarborEntry = { type: "movie" | "series"; id: string; name: string };

export function catalogId(type: string, id: string, anime = false) {
  if (type !== "movie" && type !== "series") return null;
  if (/^tt\d{7,10}$/.test(id)) {
    // TasteLog sends Anime back to Harbor as a series. Preserve an explicit film.
    const category = type === "movie" ? "movies" : anime ? "anime" : "tv";
    return { quickAdd: "imdb", category, externalId: id };
  }
  const match = /^(tmdb:movie|tmdb:tv|mal):([1-9]\d{0,9})$/.exec(id);
  if (!match || (type === "movie") !== (match[1] === "tmdb:movie")) return null;
  const category = match[1] === "mal" ? "anime" : type === "series" ? "tv" : "movies";
  return { quickAdd: category === "anime" ? "mal" : "tmdb", category, externalId: match[2] };
}

export function detailHint(link: string) {
  const parts =
    /^(?:harbor:\/\/|stremio:\/\/\/?|https:\/\/web\.stremio\.com\/#\/)detail\/(movie|series)\/([^/?#\s]+)(?:\/([^/?#\s]+))?\/?$/.exec(
      link,
    );
  if (!parts) return null;
  try {
    const id = decodeURIComponent(parts[2]);
    const hint = catalogId(parts[1], id);
    if (!hint || !parts[3]) return hint;
    const video = decodeURIComponent(parts[3]);
    if (video === id) return hint;
    if (parts[1] !== "series" || !video.startsWith(id + ":")) return null;
    const ep = /^([1-9]\d{0,4}):([1-9]\d{0,5})$/.exec(video.slice(id.length + 1));
    return ep ? { ...hint, season: ep[1], episode: ep[2] } : null;
  } catch {
    return null;
  }
}

function validName(name: string) {
  return (
    name.length > 0 &&
    name.length <= 200 &&
    name.trim() === name &&
    !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\p{Bidi_Control}\uFFFD]/u.test(name)
  );
}

const prefix = "tastelog-harbor://watchlist/v1?";

export function requestUrl({ type, id, name }: HarborEntry) {
  if (!catalogId(type, id) || !validName(name)) return null;
  return prefix + new URLSearchParams({ type, id, name });
}

export function readRequest(raw: string): HarborEntry | null {
  if (raw.length > 2500 || !raw.startsWith(prefix)) return null;
  const params = new URLSearchParams(raw.slice(prefix.length));
  const type = params.get("type");
  if (type !== "movie" && type !== "series") return null;
  const entry = { type, id: params.get("id") ?? "", name: params.get("name") ?? "" } as HarborEntry;
  return requestUrl(entry) === raw ? entry : null;
}

export function quickAddUrl(
  origin: string | undefined,
  type: string,
  id: string,
  name: string,
  anime: boolean,
) {
  if (!origin || !validName(name)) return null;
  const hint = catalogId(type, id, anime);
  if (!hint) return null;
  try {
    const url = new URL(origin);
    if (url.origin !== origin || !/^https?:$/.test(url.protocol)) return null;
    if (url.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
      return null;
    return origin + "/admin/library?" + new URLSearchParams({ ...hint, title: name });
  } catch {
    return null;
  }
}

// Rebuild the exact address from catalog fields at the browser boundary. Extra
// parameters, fragments, credentials and other origins cannot survive this check.
export function readQuickAdd(origin: string | undefined, raw: string) {
  if (!origin || raw.length > 5000) return null;
  let params: URLSearchParams;
  try {
    params = new URL(raw).searchParams;
  } catch {
    return null;
  }
  const provider = params.get("quickAdd");
  const category = params.get("category");
  const externalId = params.get("externalId");
  const title = params.get("title");
  if (!provider || !category || !externalId || !title) return null;
  const type = category === "movies" ? "movie" : "series";
  let id = externalId;
  if (provider === "tmdb") id = (type === "movie" ? "tmdb:movie:" : "tmdb:tv:") + externalId;
  if (provider === "mal") id = "mal:" + externalId;
  if (quickAddUrl(origin, type, id, title, category === "anime") !== raw) return null;
  return { category, provider, externalId, title };
}

type LocalWatchlist = {
  profile: () => string | null;
  has: (id: string) => boolean;
  confirm: (entry: HarborEntry) => Promise<boolean>;
  insert: (entry: HarborEntry) => boolean;
};

export async function reviewWatchlist(raw: string, port: LocalWatchlist) {
  const entry = readRequest(raw);
  if (!entry) return "invalid";
  try {
    const owner = port.profile();
    if (!owner) return "restricted";
    if (port.has(entry.id)) return "present";
    if (!(await port.confirm(entry))) return "cancelled";
    if (port.profile() !== owner) return "restricted";
    if (port.has(entry.id)) return "present";
    if (!port.insert(entry)) return "uncertain";
    return port.profile() === owner && port.has(entry.id) ? "added" : "uncertain";
  } catch {
    return "uncertain";
  }
}
