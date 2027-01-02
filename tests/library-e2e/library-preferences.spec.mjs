import {openEditor} from '../fixtures/editor.mjs';
import { test, expect } from '@playwright/test';
import { suggestions } from '../fixtures/works.ts';

const origin = 'http://localhost:3211';

async function login(page) {
  await page.goto('/admin/library');
  await page.getByLabel('Email', { exact: true }).fill('owner@library.test');
  await page.getByLabel('Password', { exact: true }).fill('library-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Add (title|your first title)$/ })).toBeVisible();
}

async function command(request, cmd) {
  const current = await (await request.get(`${origin}/api/library`)).json();
  const response = await request.post(`${origin}/api/library`, {
    headers: { Origin: origin },
    data: { revision: current.revision, requestId: crypto.randomUUID(), command: cmd },
  });
  expect(response.status()).toBe(200);
  return response.json();
}

test('year activity includes collection status, list rows stay transparent, and rating scale can switch to 10', async ({ page }) => {
  await login(page);
  const game = suggestions.find(work => work.type === 'games');
  expect(game).toBeTruthy();
  const previousState = (await (await page.request.get(`${origin}/api/library`)).json()).state;
  try {
  const stamp = '2024-06-15T12:00:00.000Z';
  await command(page.request, {
    op: 'restore',
    state: {
      works: [game],
      records: [{
        workId: game.id,
        status: 'active',
        rating: 4,
        visibility: 'private',
        favorite: null,
        notes: '',
        episodes: 0,
        season: 1,
        platform: 'PC',
        hours: null,
        addedAt: stamp,
        updatedAt: stamp,
        deletedAt: null,
      }],
      events: [],
      lists: [],
      applied: [],
    },
  });

  await page.goto('/admin/library?view=overview');
  await page.getByRole('button', { name: '2024', exact: true }).click();
  await expect(page.locator('.library-stats .stats-total')).toHaveText('1');
  const gamesRow = page.locator('.library-stats .stats-bar-row').filter({ hasText: 'Games' });
  await expect(gamesRow.locator('.stats-bar-value')).toHaveText('1');
  await expect(page.getByText('Titles with dated library activity · 2024', { exact: true })).toBeVisible();

  await page.goto('/admin/library?view=collection&type=games&status=all&viewMode=list');
  const row = page.locator('.collection-row').first();
  await expect(row).toBeVisible();
  expect(await row.evaluate(element => getComputedStyle(element).backgroundColor)).toBe('rgba(0, 0, 0, 0)');

  await page.goto('/admin/library?view=settings');
  await page.getByRole('button', { name: '10-point', exact: true }).click();
  await page.goto('/admin/library?view=collection&type=games&status=all');
  await expect(page.getByText('8/10', { exact: true }).first()).toBeVisible();
  await openEditor(page,page.getByRole('button', { name: game.title, exact: true }));
  const rating = page.getByRole('slider', { name: 'My current rating', exact: true });
  await expect(rating).toHaveAttribute('max', '10');
  await expect(rating).toHaveAttribute('aria-valuetext', '8 out of 10');
  await rating.focus();
  await page.keyboard.press('ArrowRight');
  await expect(rating).toHaveValue('9');
  const saving = page.waitForResponse(r => new URL(r.url()).pathname === '/api/library' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  expect((await saving).status()).toBe(200);
  const saved = await (await page.request.get('/api/library')).json();
  expect(saved.state.records[0].rating).toBe(4.5);

  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.reload();
  await expect(page.getByText('9/10', { exact: true }).first()).toBeVisible();
  } finally {
    await command(page.request, { op: 'restore', state: previousState });
  }
});

test('older activity stays reachable across calendar years and excludes deleted titles', async ({ page }) => {
  await login(page);
  const original = (await (await page.request.get('/api/library')).json()).state;
  const works = suggestions.slice(0, 3);
  const records = works.map((work, index) => ({
    workId: work.id, status: 'completed', rating: 4, visibility: 'private', favorite: null,
    notes: '', episodes: 0, season: 1, platform: '', hours: null,
    addedAt: ['2001', '2011', '1991'][index] + '-02-01T00:00:00.000Z',
    updatedAt: '2020-07-15T00:00:00.000Z', deletedAt: index === 2 ? '2020-07-16T00:00:00.000Z' : null,
  }));
  try {
    await command(page.request, { op: 'restore', state: { works, records, events: [], lists: [], applied: [] } });
    await page.goto('/admin/library');
    const earlier = page.getByRole('combobox', { name: 'Earlier activity years' });
    await expect(earlier.locator('option')).toHaveText(['Earlier', '2011', '2001']);
    await earlier.selectOption('2001');
    await expect(page.locator('.library-stats .stats-total')).toHaveText('1');
    await page.getByRole('button', { name: '2020', exact: true }).click();
    await expect(page.locator('.library-stats .stats-total')).toHaveText('2');
    await expect(earlier).toHaveValue('');
  } finally {
    await command(page.request, { op: 'restore', state: original });
  }
});

test('workspace order persists across sessions without changing visibility, export or games', async ({ page, browser }) => {
  await login(page);
  const original = (await (await page.request.get('/api/library')).json()).state;
  const game = { ...suggestions.find(w => w.type === 'games'), title: 'Hidden game', poster: '' };
  const film = { ...suggestions[0], title: 'A film', poster: '' };
  const other = await browser.newPage();
  try {
    await command(page.request, { op: 'restore', state: { works: [], records: [], events: [], lists: [], applied: [] } });
    for (const work of [game, film]) await command(page.request, { op: 'save', work, patch: { status: 'backlog', visibility: 'public' } });
    const before = await (await page.request.get('/api/library?steam=summary')).json();
    await page.goto('/admin/library?view=settings');
    const workspace = page.locator('#workspace');
    await workspace.getByLabel('Games', {exact:true}).uncheck();
    // Cross Continue and Activity, keeping this explicit order on reload.
    await workspace.getByRole('button', { name: 'Move Up next up' }).click();
    await workspace.getByRole('button', { name: 'Move Up next up' }).click();
    const save = async () => {
      const saved = page.waitForResponse(r => r.url().endsWith('/api/library') && r.request().method() === 'POST');
      await workspace.getByRole('button', {name:'Save workspace'}).click();
      expect((await saved).ok()).toBe(true);
    };
    await save();
    await login(other);
    await expect(other.locator('[data-section]').first()).toHaveAttribute('data-section','plans');
    await expect(other.getByText(game.title, {exact:true})).toHaveCount(0);
    await other.getByRole('button', { name:'Pick for me' }).click();
    await expect(other.getByRole('dialog').getByRole('button',{name:'Games'})).toHaveCount(0);
    await other.keyboard.press('Escape');
    await other.goto('/admin/library?view=collection&type=games&status=all');
    await expect(other.getByRole('button',{name:game.title,exact:true})).toBeVisible();
    await expect(other.getByRole('link',{name:'Manage categories'})).toBeVisible();
    const backup = await (await page.request.get('/api/library/export')).json();
    expect(backup.state.works).toHaveLength(2);
    expect(backup.state.preferences.sections[0]).toBe('plans');
    const after = await (await page.request.get('/api/library?steam=summary')).json();
    expect(after.works).toEqual(before.works);
    expect(after.records).toEqual(before.records);
    const shared = (await (await page.request.get('/api/library?preview=visitor')).json()).state;
    expect(shared.records).toHaveLength(2);
    expect(shared.preferences).toBeUndefined();
    for (const name of ['Movies', 'TV shows', 'Anime', 'Manga & Comics', 'Books', 'Music']) {
      await workspace.getByRole('checkbox', { name, exact: true }).uncheck();
    }
    await save();
    await other.goto('/admin/library');
    await expect(other.getByRole('button',{name:'Pick for me'})).toHaveCount(0);
    await other.getByRole('link',{name:'Workspace settings'}).click();
    await other.getByRole('link',{name:'Data and backups',exact:true}).click();
    await expect(other.getByRole('link',{name:'Download complete backup'})).toBeVisible();
    await workspace.getByRole('button',{name:'Reset workspace'}).click();
    await save();
    await other.goto('/admin/library?view=collection&status=all');
    await expect(other.getByRole('button',{name:game.title,exact:true})).toBeVisible();
  } finally {
    await other.close();
    await command(page.request, { op: 'restore', state: original });
  }
});
