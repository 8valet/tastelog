// With no arguments, run only against reviewed, patched Harbor source in a disposable checkout.
// Native dialogs, navigation and storage are synthetic. Unexpected provider calls fail the test.
import ts from "typescript";
import vm from "node:vm";
import fs from "node:fs";
import assert from "node:assert/strict";
// CI exercises the actual watchlist functions added by each patch. Stub only
// Harbor's surrounding storage and profile APIs, with no installed app required.
function fixtureModules(variant) {
  assert.ok(["harbor", "community"].includes(variant));
  const source = (path) => fs.readFileSync(new URL(path, import.meta.url), "utf8");
  const file = source(variant + ".patch").split("+++ b/src/lib/watchlist.ts")[1].split("diff --git")[0];
  const addition = file.split(/\r?\n/).filter((line) => line.startsWith("+")).map((line) => line.slice(1)).join("\n");
  assert.match(addition, /export function insertReviewedLocal\(/);
  const watchlist = `
    import { isNuvioProviderActive } from "@/lib/nuvio/nuvio-sync";
    const LEGACY_KEY = "harbor.watchlist.v1";
    const KEY = LEGACY_KEY;
    const memoryFallback = null, subs = [];
    const activeProfileId = () => JSON.parse(localStorage.getItem("harbor.profiles.v1") || "null")?.activeId;
    const storeKey = () => KEY + "." + activeProfileId();
    const toEntry = (entry) => ({...entry});
    export function readLocalEntries() {
      return JSON.parse(localStorage.getItem(${variant === "community" ? "storeKey()" : "KEY"}) || "[]").filter(Boolean);
    }
    const read = () => new Map(readLocalEntries().map((item) => [item.id || item, item]));
    const readSnapshot = read;
    export const watchlistHas = (id) => read().has(id);
    ${addition}
  `;
  return { watchlist, "harbor-link": source("../../lib/library/harbor-link.ts"), tastelog: source("tastelog.ts") };
}
const option = process.argv[2];
if (option && !option.startsWith("--fixture=")) throw new Error("Unknown verification option");
const variant = option?.slice("--fixture=".length);
const fixtures = option ? fixtureModules(variant) : null;
const community = fixtures
  ? variant === "community"
  : fs.readFileSync("src/lib/watchlist.ts", "utf8").includes("const KEY_PREFIX");
let nuvio = false;
const key = community ? "harbor.watchlist.v1.alpha" : "harbor.watchlist.v1",
  profiles = "harbor.profiles.v1";
let writes = 0,
  quota = false,
  onWrite = () => {},
  ok = true,
  actions = [],
  prompts = 0,
  launches = 0,
  prompt = "",
  onPrompt = () => {},
  last = "",
  launch = "";
const owner = { id: "alpha", isPrimary: true },
  map = new Map();
const select = (...profilesList) =>
  map.set(profiles, JSON.stringify({ activeId: owner.id, profiles: profilesList }));
const localStorage = {
  getItem: (k) => map.get(k) ?? null,
  setItem(k, v) {
    assert.equal(k, key);
    writes++;
    if (quota) throw Error("quota");
    map.set(k, v);
    onWrite();
  },
};
const plugins = {
  "@/lib/nuvio/nuvio-sync": { isNuvioProviderActive: () => nuvio },
  "@/lib/cinemeta": { persistableAddonOrigin: () => undefined, persistableVideos: () => undefined },
  "@tauri-apps/plugin-opener": {
    openUrl: async (url) => {
      launches++;
      launch = url;
    },
  },
  "@tauri-apps/plugin-dialog": {
    confirm: async (text) => {
      prompts++;
      prompt = text;
      onPrompt();
      return ok;
    },
    message: async (s) => {
      last = s;
    },
  },
};
function load(name) {
  const source = (fixtures ? fixtures[name] : fs.readFileSync("src/lib/" + name + ".ts", "utf8"))
    .replace("import.meta.env.VITE_TASTELOG_ORIGIN", '"http://localhost:47971"');
  const out = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(out, {
    URL,
    URLSearchParams,
    localStorage,
    console,
    exports,
    require: (k) =>
      plugins[k] ??
      new Proxy(
        {},
        {
          get: (_, prop) => () => {
            actions.push([k, prop]);
            throw Error(k);
          },
        },
      ),
  });
  return (plugins["@/lib/" + name] = exports);
}
const wire = load("harbor-link"),
  watch = load("watchlist"),
  receiver = load("tastelog");
const raw = wire.requestUrl({ id: "tt1234567", type: "movie", name: "Lower Tide" });
const wait = () => new Promise((r) => setImmediate(r));
async function send(url = raw) {
  last = "";
  assert.equal(receiver.handleTasteLog(url), true);
  await wait();
  return last;
}
assert.equal(receiver.handleTasteLog("stremio://detail/movie/tt1234567"), false);
assert.equal(receiver.handleTasteLog("harbor://tastelog/watchlist/v1?type=movie"), false);
assert.match(await send(raw + "&redirect=bad"), /Unsupported/);
select(owner, { id: "beta" });
assert.match(await send(), /unrestricted/);
select({ ...owner, passwordHash: "mock" });
assert.match(await send(), /unrestricted/);
select(owner);
ok = false;
await send();
assert.equal(writes, 0);
ok = true;
if (community) {
  nuvio = true;
  assert.match(await send(), /unrestricted/);
  assert.equal(writes, 0);
  nuvio = false;
}
map.set(key, "[null]");
assert.match(await send(), /verify/);
assert.equal(writes, 0);
map.set(key, '["legacy"]');
quota = true;
assert.match(await send(), /verify/);
assert.equal(map.get(key), '["legacy"]');
quota = false;
receiver.handleTasteLog(raw);
receiver.handleTasteLog(raw);
await wait();
assert.match(last, /Added/);
assert.equal(watch.readLocalEntries().length, 2);
assert.equal(JSON.parse(map.get(key))[0], "legacy");
assert.match(await send(), /Already/);
assert.equal(writes, 2);
assert.equal(prompts, 4);
assert.deepEqual(actions, []);
const url = receiver.tasteLogLink("mal:44", "series", "Paper Skies", true);
await receiver.sendToTasteLog(url.replace("localhost", "elsewhere.test"));
await receiver.sendToTasteLog(url + "&redirect=bad");
assert.match(last, /Unsupported/);
select({ ...owner, kid: true });
await receiver.sendToTasteLog(url);
assert.match(last, /unrestricted/);
assert.equal(prompts, 4);
select(owner);
onPrompt = () => select(owner, { id: "beta" });
await receiver.sendToTasteLog(url);
assert.match(last, /profile changed/);
assert.equal(launches, 0);
onPrompt = () => {};
select(owner);
ok = false;
await receiver.sendToTasteLog(url);
assert.equal(launch, "");
ok = true;
await Promise.all([receiver.sendToTasteLog(url), receiver.sendToTasteLog(url)]);
assert.equal(launches, 1);
assert.match(prompt, /anime · MAL · 44/);
assert.equal(
  launch,
  "http://localhost:47971/admin/library?quickAdd=mal&category=anime&externalId=44&title=Paper+Skies",
);
for (const [type, id, query] of [
  ["movie", "tt1234567", "quickAdd=imdb&category=movies&externalId=tt1234567"],
  ["series", "tmdb:tv:321", "quickAdd=tmdb&category=tv&externalId=321"],
]) {
  await receiver.sendToTasteLog(receiver.tasteLogLink(id, type, "Winter Orchard", false));
  assert.equal(launch, "http://localhost:47971/admin/library?" + query + "&title=Winter+Orchard");
}
assert.equal(writes, 2);
onWrite = () => select(owner, { id: "beta" });
const series = wire.requestUrl({ id: "tmdb:tv:321", type: "series", name: "Winter Orchard" });
assert.match(await send(series), /verify/);
onWrite = () => {};
select(owner);
assert.match(await send(series), /Already/);
assert.equal(writes, 3);
assert.deepEqual(actions, []);
console.log(
  "PASS · consent, cancellation, profile changes, quota, duplicate delivery, readback, no cloud calls, browser destination",
);
