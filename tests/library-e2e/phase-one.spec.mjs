import { test, expect } from '@playwright/test';
import { suggestions } from '../fixtures/works.ts';

const movie = { ...suggestions[0], id: 'manual:moon', title: 'Moon Garden' };
const secret = { ...movie, id: 'manual:hidden', title: 'UNSHARED_MARKER' };
const read = async (request, query = '') => (await request.get('/api/library' + query)).json();
async function write(page, command) {
  const { revision } = await read(page.request);
  const response = await page.request.post('/api/library', {
    headers: { Origin: new URL(page.url()).origin },
    data: { revision, requestId: crypto.randomUUID(), command },
  });
  expect(response.status(), await response.text()).toBe(200);
}
const reset = page => write(page, { op: 'restore', state: { works: [], records: [], events: [], lists: [], applied: [] } });
const share = (page, work, status = 'backlog') => write(page, { op: 'save', work, patch: { status, visibility: 'public', rating: 3 } });
// The repository's serial browser suite shares one disposable database.
let original;
test.beforeEach(async ({ page }) => {
  original = null;
  await page.goto('/admin/library');
  await page.getByLabel('Email', { exact: true }).fill('owner@library.test');
  await page.getByLabel('Password', { exact: true }).fill('library-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Add (title|your first title)$/ })).toBeVisible();
  original = (await read(page.request)).state;
  await reset(page);
});
test.afterEach(async ({ page }) => {
  if (original) await write(page, { op: 'restore', state: original });
});

test('restore a previously published list and diary entry privately', async ({ page, request }) => {
  await write(page, { op: 'log', work: movie, updateRating: false, event: {
    id: 'event:1', workId: movie.id, date: null, visibility: 'public', review: 'Published fiction', rating: null,
    kind: 'watch', spoiler: false, episodeFrom: null, episodeTo: null, season: 1,
  } });
  await write(page, { op: 'list', list: { id: 'list:1', visibility: 'public', workIds: [movie.id], name: 'My list', description: '' } });
  for (const key of ['event', 'list']) await write(page, { op: key + '-delete', id: key + ':1', restore: false });
  await page.goto('/admin/library?view=settings');
  for (const text of ['diary entry', 'My list']) {
    const row = page.locator('.ordered-row').filter({ hasText: text });
    await expect(row).toContainText('previously public');
    await row.getByRole('button', { name: 'Restore privately' }).click();
    await expect(row).toHaveCount(0);
    await expect(page.getByText(/restored privately\./i)).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss notification' }).click();
  }
  const { state } = await read(request);
  expect([state.works, state.events, state.lists]).toEqual([[], [], []]);
  expect((await read(page.request)).state.events[0].visibility).toBe('private');
  await page.goto('/library?preview=visitor&view=lists');
  await expect(page.getByText('My list')).toHaveCount(0);
});

test('publish a completed non-favorite comic and reload its shelf', async ({ page, browser, baseURL }) => {
  const comic = { ...movie, type: 'comics' };
  await write(page, { op: 'save', work: comic, patch: { status: 'completed' } });
  await write(page, { op: 'edit', workId: comic.id, patch: { visibility: 'public' } });
  const guest = await browser.newPage({ baseURL });
  await guest.goto('/library');
  await guest.reload();
  await expect(guest.getByText('Recently read')).toBeVisible();
  await expect(guest.getByRole('button', { name: comic.title })).toBeVisible();
  await guest.close();
});

test('a planned movie gets a useful link on an otherwise empty public overview', async ({ page, browser, baseURL }) => {
  await share(page, movie);
  const guest = await browser.newPage({ baseURL });
  await guest.goto('/library');
  await expect(guest.getByText('No published titles yet.')).toHaveCount(0);
  await guest.getByRole('link', { name: 'View 1 shared title', exact: true }).click();
  await expect(guest).toHaveURL(/type=movies&status=all/);
  await expect(guest.getByRole('button', { name: movie.title })).toBeVisible();
  await guest.close();
});

test('visitor preview stays public across every navigation and indexed request', async ({ page, request }) => {
  await share(page, movie);
  await write(page, { op: 'save', work: secret, patch: { status: 'completed' } });
  const listed = { ...movie, id: 'manual:list', title: 'List only' };
  await write(page, { op: 'save', work: listed, patch: { notes: 'PRIVATE_RECORD' } });
  await write(page, { op: 'list', list: { id: 'list:1', visibility: 'public', workIds: [listed.id], name: 'Weekend', description: '' } });
  const response = await page.goto('/library?preview=visitor');
  expect((await response.text()).includes(secret.title)).toBe(false);
  await expect(page.getByRole('link', { name: 'Exit preview' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Add (title|your first title)$/ })).toHaveCount(0);
  for (const q of ['', '&browse=1&status=all', '&work=' + movie.id, '&work=' + listed.id, '&work=' + secret.id]) {
    const path = '/api/library?preview=visitor' + q;
    const preview = await page.request.get(path);
    const guest = await request.get('/api/library?' + q.slice(1));
    expect(preview.status()).toBe(guest.status());
    expect(await preview.json()).toEqual(await guest.json());
  }
  const requests = [];
  page.on('request', r => { if (new URL(r.url()).pathname === '/api/library') requests.push(new URL(r.url())); });
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await page.getByRole('button', { name: movie.title }).click();
  await expect(page.getByRole('heading',{name:/^Diary/})).toBeVisible();
  await page.getByRole('link',{name:/Back to library/}).click();
  await page.getByRole('link', { name: 'Lists', exact: true }).click();
  await page.getByText('Weekend').click();
  await expect(page.getByRole('button', { name: listed.title })).toBeVisible();
  await page.getByRole('link', { name: 'Diary', exact: true }).click();
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/preview=visitor/);
  await page.goBack();
  await page.reload();
  await expect(page).toHaveURL(/preview=visitor/);
  expect(requests.length).toBeGreaterThanOrEqual(2);
  expect(requests.every(url => url.searchParams.get('preview') === 'visitor')).toBe(true);
  await page.getByRole('link', { name: 'Exit preview' }).first().click();
  await expect(page.getByRole('button', { name: /^Add (title|your first title)$/ })).toBeVisible();
});

test('an active movie uses the watch action and diary only is the shared default', async ({ page, request }) => {
  await share(page, movie, 'active');
  const before = await read(request);
  await page.reload();
  const row = page.locator('.continue-row').filter({ hasText: movie.title });
  await expect(row).toContainText('Watching');
  await row.getByRole('button', { name: 'Log a watch' }).click();
  const update = page.getByLabel('Also update my shared collection');
  await expect(update).not.toBeChecked();
  await page.getByRole('slider').press('End');
  await expect(page.getByLabel('Also update my current rating')).toBeDisabled();
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await read(request)).toEqual(before);
  await row.getByRole('button', { name: 'Log a watch' }).click();
  await update.check();
  await page.getByRole('slider').press('End');
  await page.getByLabel('Also update my current rating').check();
  await expect(page.getByText(/Visitors will see/)).toBeVisible();
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const { state } = await read(request);
  expect(state.records[0]).toMatchObject({ status: 'completed', rating: 5 });
  expect(state.events).toHaveLength(0);
});

test('reviewed backup starts private, undo and explicit sharing both work', async ({ page, request }) => {
  await share(page, movie);
  const backup = await (await page.request.get('/api/library/export')).json();
  expect(backup.version).toBe(2);
  await reset(page);
  await page.goto('/admin/library?view=settings');
  const file = page.getByLabel('Review a library backup');
  const upload = data => file.setInputFiles({ name: 'library.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  await upload({ ...backup, version: 99 });
  await expect(page.getByText(/not a supported library backup/)).toBeVisible();
  await expect(page.getByText('Restore review', { exact: true })).toHaveCount(0);
  await upload({ ...backup, version: 1, format: 'aziz-library', state: { ...backup.state, overview: { tv: { label: 'Favorites', workIds: [] } } } });
  await expect(page.getByText(/1 public · 0 private/)).toBeVisible();
  const shareItems = page.getByLabel('Publish the items marked public in this backup');
  await expect(shareItems).not.toBeChecked();
  const restore = async () => {
    await page.getByLabel('I want to replace this library with the reviewed backup.').check();
    await page.getByRole('button', { name: 'Restore reviewed backup' }).click();
    await expect(page.getByText('Backup restored.', { exact: true })).toBeVisible();
  };
  await restore();
  expect((await read(request)).state.records).toHaveLength(0);
  expect((await read(page.request)).state.records[0].visibility).toBe('private');
  await page.getByRole('button', { name: 'Undo this restore' }).click();
  await expect(page.getByText('The pre-restore library was recovered.')).toBeVisible();
  expect((await read(page.request)).state.records).toHaveLength(0);
  const publishedProfile = { name: 'Casey', bio: 'Synthetic public bio for review' };
  await upload({ ...backup, state: { ...backup.state, preferences: { visibleTypes: ['tv'] }, publishedProfile } });
  await expect(page.getByText(/2 public · 0 private/)).toBeVisible();
  await expect(page.getByText(publishedProfile.bio, { exact: true })).toBeVisible();
  await expect(shareItems).not.toBeChecked();
  await shareItems.check();
  await restore();
  const shared = (await read(request)).state;
  expect(shared.records[0].visibility).toBe('public');
  expect(shared.publishedProfile).toEqual(publishedProfile);
  expect(shared).not.toHaveProperty('preferences');
  expect((await read(page.request)).state.preferences).toEqual({ visibleTypes: ['tv'] });
});

test('Add / Log follows the saved status and clears stale filters', async ({ page }) => {
  await write(page, { op: 'save', work: movie, patch: {} });
  await page.goto('/admin/library?view=collection&type=games&genre=Drama&page=4');
  for (const [option, status] of [
    ['Start watching', 'active'], ['Add to wishlist', 'wishlist'],
    ['Mark Watched · date unknown', 'completed'], ['Plan to watch', 'backlog'], ['Log a watch / rewatch', 'completed'],
  ]) {
    await page.getByRole('button', { name: /^Add (title|your first title)$/ }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /Moon Garden/ }).click();
    await dialog.getByRole('combobox', { name: 'What would you like to do?' }).click();
    await page.getByRole('option', { name: option, exact: true }).click();
    await dialog.getByRole('button', { name: 'Save entry' }).click();
    await expect(page.getByRole('button', { name: movie.title, exact: true })).toBeFocused();
    const params = new URL(page.url()).searchParams;
    expect(Object.fromEntries(params)).toEqual({ view: 'collection', type: 'movies', status, sort: 'updated' });
  }
});

test('backup undo expires after a subsequent owner edit', async ({ page }) => {
  await share(page, movie);
  await write(page, { op: 'remove', workId: movie.id, restore: false });
  const backup = await (await page.request.get('/api/library/export')).json();
  await page.goto('/admin/library?view=settings');
  await page.getByLabel('Review a library backup').setInputFiles({
    name: 'library.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
  });
  await page.getByLabel('I want to replace this library with the reviewed backup.').check();
  await page.getByRole('button', { name: 'Restore reviewed backup' }).click();
  const undo = page.getByRole('button', { name: 'Undo this restore' });
  await expect(undo).toBeEnabled();
  await page.getByRole('button', { name: 'Restore privately' }).click();
  await expect(page.getByText('Collection entry restored privately.')).toBeVisible();
  await expect(undo).toHaveCount(0);
});

test('a guest tab stays in public scope when another tab signs in', async ({ page, browser, baseURL }) => {
  await write(page, { op: 'save', work: secret, patch: {} });
  await share(page, movie);
  const other = await browser.newContext({ baseURL });
  const tab = await other.newPage();
  await tab.goto('/library');
  await expect(tab.getByRole('link', { name: 'Owner login' })).toBeVisible();
  await other.addCookies(await page.context().cookies());
  await tab.getByRole('link', { name: 'Collection', exact: true }).click();
  await expect(tab.getByRole('button', { name: movie.title })).toBeVisible();
  await expect(tab.getByRole('button', { name: secret.title })).toHaveCount(0);
  await other.close();
});

test('switching titles resets diary publication and review', async ({ page }) => {
  await share(page, movie);
  await share(page, secret);
  await page.reload();
  await page.getByRole('button', { name: /^Add (title|your first title)$/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Moon Garden/ }).click();
  await dialog.getByRole('combobox', { name: 'What would you like to do?' }).click();
  await page.getByRole('option', { name: 'Log a watch / rewatch' }).click();
  await page.getByText('Add a review (optional)').click();
  await dialog.getByLabel('Review', { exact: true }).fill('Only for the first title');
  await dialog.getByRole('combobox', { name: 'Diary visibility' }).click();
  await page.getByRole('option', { name: 'Publish this diary entry' }).click();
  await dialog.getByText('Choose another title').click();
  await dialog.getByRole('button', { name: /UNSHARED_MARKER/ }).click();
  await expect(dialog.getByRole('combobox', { name: 'Diary visibility' })).toContainText('Private');
  await page.getByText('Add a review (optional)').click();
  await expect(dialog.getByLabel('Review', { exact: true })).toHaveValue('');
});

test('a diary-only save stays reachable when the index sorts tied timestamps differently', async ({ page }) => {
  const film = { ...movie, title: 'Äther' };
  await share(page, film);
  const { state } = await read(page.request);
  for (let i = 0; i < 24; i++) {
    const id = 'manual:other' + i;
    state.works.push({ ...movie, id, title: 'B' + i });
    state.records.push({ ...state.records[0], workId: id });
  }
  await write(page, { op: 'restore', state });
  await page.reload();
  await page.getByRole('button', { name: /^Add (title|your first title)$/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Äther/ }).click();
  await dialog.getByRole('combobox', { name: 'What would you like to do?' }).click();
  await page.getByRole('option', { name: 'Log a watch / rewatch' }).click();
  await dialog.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByRole('button', { name: film.title, exact: true })).toBeFocused();
});

test('Continue keeps the correct labels and actions for all seven media', async ({ page }) => {
  const types = [
    ['tv', 'Watching', 'Mark Watched'], ['anime', 'Watching', 'Mark Watched'],
    ['games', 'Playing', 'Log finish'], ['comics', 'Reading', 'Mark Read'], ['movies', 'Watching', 'Log a watch'],
    ['books', 'Reading · Print', 'Log a read'], ['music', 'Listening', 'Log a listen'],
  ];
  for (const [type, label, action] of types) {
    await reset(page);
    const work = { ...movie, type, id: 'manual:' + type, ...(type==='music' && {music:{kind:'album',credits:['Rae Grey']}}), ...(type==='books' && {format:'Print',book:{authors:['Rae Grey']}}) };
    await write(page, { op: 'save', work, patch: { status: 'active', rating: 3 } });
    await page.reload();
    const row = page.locator('.continue-row');
    await expect(row.getByText(label, { exact: true })).toBeVisible();
    await row.getByRole('button', { name: action, exact: true }).click();
    if (action.startsWith('Mark')) {
      await page.getByRole('button', { name: 'Undo', exact: true }).click();
      await expect(page.getByText('Progress restored.', { exact: true })).toBeVisible();
      await expect(row).toBeVisible();
    } else {
      await page.getByRole('button', { name: 'Save entry' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const { state } = await read(page.request);
      expect(state.events[0].kind).toBe(type === 'music' ? 'listen' : type === 'movies' ? 'watch' : 'completion');
      expect(state.records[0].rating).toBe(3);
    }
  }
});

test('preview link remains public through search and session expiry', async ({ page }) => {
  await share(page, movie);
  await write(page, { op: 'save', work: secret, patch: { visibility: 'private', favorite: 1 } });
  await page.reload();
  await page.getByRole('link', { name: 'Preview as visitor' }).click();
  await expect(page.getByRole('link', { name: 'View 1 shared title' })).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async value => { window.copied = value; } } });
  });
  await page.getByRole('button', { name: 'Copy public link' }).first().click();
  expect(await page.evaluate(() => window.copied)).toBe(new URL('/library', page.url()).href);
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  await page.getByRole('searchbox').fill(secret.title);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByText('No matching titles', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/preview=visitor/);
  const cookies = await page.context().cookies();
  try {
    await page.context().clearCookies();
    await page.reload();
    await expect(page.getByRole('link', { name: 'Exit preview' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Add (title|your first title)$/ })).toHaveCount(0);
    expect((await page.request.get('/api/library/export')).status()).toBe(401);
  } finally {
    await page.context().addCookies(cookies);
  }
});
