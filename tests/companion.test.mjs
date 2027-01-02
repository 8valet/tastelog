import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { preview } from '../companion/links.mjs';

const installation = 'https://shelf.example';
const film = 'https://www.themoviedb.org/movie/123';
const mbid = '95e75b88-df27-4e56-9c64-53d50a75dd93';

// Fixture strings only. No catalog, installed extension or account required.
function checkPreview(origin, pageUrl) {
  const target = preview(origin, pageUrl);
  assert.equal(typeof target, 'string');
  const url = new URL(target);
  assert.equal(url.origin, new URL(origin).origin);
  assert.equal(url.pathname, '/admin/library');
  assert.equal(url.username + url.password + url.hash, '');
  assert.deepEqual([...url.searchParams], [['quickAdd', pageUrl]]);
  assert.ok(url.search.includes(encodeURIComponent(pageUrl)));
}

test('Companion passes exactly one encoded catalog URL to the owner preview', () => {
  for (const pageUrl of [
    film,
    'https://web.stremio.com/#/detail/movie/tt1234567',
    'https://web.stremio.com/#/detail/series/tt1234567/tt1234567%3A2%3A3',
    'https://www.themoviedb.org/tv/987',
    'https://myanimelist.net/anime/101',
    'https://myanimelist.net/manga/102',
    'https://openlibrary.org/books/OL123M',
    ...['artist', 'recording', 'release', 'release-group'].map(kind => 'https://musicbrainz.org/' + kind + '/' + mbid),
  ]) checkPreview(installation, pageUrl);
  checkPreview('http://localhost:4321', film);
});

test('Companion requires an installation origin, with local HTTP for development only', () => {
  for (const origin of [
    '', 'shelf.example', 'http://shelf.example', 'http://localhost.example:4321',
    'https://owner:secret@shelf.example', 'https://shelf.example/private',
    'https://shelf.example?to=https://elsewhere.example', 'https://shelf.example/#other',
    'file:///local', 'chrome://settings', '//shelf.example',
  ]) assert.throws(() => preview(origin, film), 'Rejected origin expected for ' + origin);
});

test('Companion rejects unsupported, ambiguous or malformed source links', () => {
  for (const pageUrl of [
    'https://web.stremio.com/#/detail/movie/tt1234567?token=abc',
    'https://web.stremio.com/#/detail/series/tt1234567/tt9988776:1:2',
    '', '/movie/123', 'http://www.themoviedb.org/movie/123',
    'https://owner@www.themoviedb.org/movie/123',
    'https://www.themoviedb.org.example/movie/123',
    'https://www.themoviedb.org:8443/movie/123',
    film + '?tracking=1', film + '#details', film + '/credits',
    'https://www.themoviedb.org/redirect?url=' + encodeURIComponent(film),
    'https://www.themoviedb.org/tv/0', 'https://myanimelist.net/anime/no-id',
    'https://myanimelist.net/manga/12?next=elsewhere', 'https://openlibrary.org/works/OL123W',
    'https://openlibrary.org/books/OL123W', 'https://musicbrainz.org/recording/123',
    'https://musicbrainz.org/artist/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaZ',
    'https://musicbrainz.org/label/' + mbid, 'https://store.steampowered.com/app/123',
    'https://www.imdb.com/title/tt1234567/', 'https://www.igdb.com/games/winter-orchard',
    'https://example.org/?url=' + encodeURIComponent(film),
  ]) assert.throws(() => preview(installation, pageUrl), 'Rejected link expected for ' + pageUrl);
});

test('Companion uses temporary active-tab access without persistent site access', () => {
  const manifest = JSON.parse(readFileSync(new URL('../companion/manifest.json', import.meta.url), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.action);
  assert.ok(manifest.permissions.includes('activeTab'));
  for (const key of ['permissions', 'optional_permissions']) {
    for (const permission of manifest[key] ?? []) assert.ok(['activeTab', 'storage'].includes(permission), permission);
  }
  for (const key of ['host_permissions', 'optional_host_permissions', 'content_scripts']) {
    assert.deepEqual(manifest[key] ?? [], [], key);
  }
});
