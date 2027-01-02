import { expect } from '@playwright/test';
import axe from 'axe-core';
import { types } from '../../lib/library/media.ts';
import { panels } from '../../lib/library/page-label.ts';
import { emptyLibraryTest as test } from '../fixtures/empty-library.mjs';

async function addPrivateSamples(page, baseURL) {
  const headers = { Origin: baseURL };
  const api = page.request;
  expect((await api.post('/api/library/auth', {
    headers, data: { email: 'owner@library.test', password: 'library-test-password' },
  })).ok()).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/admin/library');
  const starter = page.getByRole('region', { name: 'Start your library' });
  for (const name of ['Books', 'Music', 'Manga & Comics']) {
    const button = starter.getByRole('button', { name, exact: true });
    if (await button.getAttribute('aria-pressed') !== 'true') {
      await button.click();
      await expect(starter.locator('.starter-picker')).toHaveAttribute('aria-busy', 'false');
    }
  }
  await starter.getByText('Try a sample library', {exact: true}).click();
  await starter.getByRole('button', { name: 'Add private samples' }).click();
  await expect(page.getByText('Private samples added.', {exact: true})).toBeVisible();
  const state = (await checkedRead(api, '')).state;
  expect(state.records).toHaveLength(types.length);
  expect(state.records.every(item => item.visibility === 'private')).toBe(true);
  return state;
}

async function checkedRead(client, query, status = 200) {
  const response = await client.get('/api/library' + query);
  expect(response.status()).toBe(status);
  expect(response.headers()['cache-control']).toContain('no-store');
  return response.json();
}

test('Seven private shelves, core screens and settings fit narrow and wide screens', async ({page, request, baseURL}) => {
  test.setTimeout(180_000);
  const state = await addPrivateSamples(page, baseURL);
  expect((await checkedRead(request, '')).state.works).toEqual([]);
  const pages = [
    'overview', 'diary', 'lists', 'insights', 'collection&status=all',
    'title&work=' + encodeURIComponent(state.works[0].id),
    ...types.map(type => 'collection&type=' + type + '&status=all'),
    ...panels.map(([id]) => 'settings&panel=' + id),
  ];
  for (const view of pages) {
    await test.step(view.split('&work=')[0], async () => {
      await page.goto('/admin/library?view=' + view);
      await expect(page.locator('.az-library[data-library-ready=true]')).toHaveAttribute('data-view', view.split('&')[0]);
      const mixed = view === 'collection&status=all';
      if (view.startsWith('collection')) await expect(page.locator('.collection-grid .poster-button')).toHaveCount(mixed ? types.length : 1);
      if (view.startsWith('settings')) await expect(page.locator('.settings-content')).toBeVisible();
      if (view.startsWith('title')) await expect(page.getByRole('heading', {name: state.works[0].title, exact: true}).first()).toBeVisible();
      await page.addScriptTag({ content: axe.source });
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 850 });
        await expect(page.locator(width < 760 ? '.phone-dock' : '.masthead')).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        if (mixed || view.startsWith('collection&type=games') || view.startsWith('collection&type=music')) {
          const ratios = await page.locator('.collection-grid .poster-frame').evaluateAll(frames =>
            frames.map(frame => frame.offsetHeight / frame.offsetWidth));
          const expected = mixed ? 1.5 : view.includes('games') ? 4/3 : 1;
          for (const ratio of ratios) expect.soft(Math.abs(ratio - expected), view + ' at ' + width).toBeLessThan(.02);
        }
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect.soft(overflow, view + ' at ' + width).toBeLessThanOrEqual(0);
        const violations = await page.evaluate(async () => {
          const result = await window.axe.run(document, {
            runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'],
          });
          return result.violations.map(({id, nodes}) => [id, nodes.map(n => n.target).slice(0, 3)]);
        });
        expect.soft(violations, view + ' at ' + width).toEqual([]);
      }
      if (view === 'diary') {
        const action = page.getByRole('button', { name: 'Choose a title', exact: true });
        await action.focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(action).toBeFocused();
      }
      if (view === 'settings&panel=integrations') {
        const summary = page.locator('.catalog-summary summary');
        await summary.focus();
        await page.keyboard.press('Space');
        await expect(page.locator('.catalog-summary .connection-row')).toHaveCount(types.length);
        await expect(page.locator('.catalog-summary .connection-row').first()).toBeVisible();
      }
    });
  }
  expect((await checkedRead(request, '')).state.works).toEqual([]);
});

test('Sharing and revoking each category updates visitor snapshots, browse and direct links', async ({page, request, baseURL}) => {
  const state = await addPrivateSamples(page, baseURL);
  const headers = { Origin: baseURL };
  const owner = page.request;
  const note = 'Private sample note for release verification';
  const change = async (workId, visibility) => {
    const {revision} = await checkedRead(owner, '');
    const response = await owner.post('/api/library', {
      headers, data: {revision, requestId: crypto.randomUUID(),
        command: {op: 'edit', workId, patch: {visibility, notes: note}}},
    });
    expect(response.status()).toBe(200);
  };
  expect((await request.get('/api/library/export')).status()).toBe(401);
  for (const work of state.works) {
    await test.step(work.type, async () => {
      const detail = '?work=' + encodeURIComponent(work.id);
      const browse = '?browse=1&status=all';
      await checkedRead(request, detail, 404);
      await change(work.id, 'public');
      const snapshot = await checkedRead(request, '');
      expect(snapshot.state.works.map(item => item.id)).toEqual([work.id]);
      const results = await checkedRead(request, browse);
      expect(results.works.map(item => item.id)).toEqual([work.id]);
      const item = await checkedRead(request, detail);
      expect(JSON.stringify(item)).toContain(work.title);
      expect(JSON.stringify([snapshot, results, item])).not.toContain(note);
      await change(work.id, 'private');
      for (const [client, preview] of [[request, ''], [owner, 'preview=visitor']]) {
        expect((await checkedRead(client, '?' + preview)).state.works).toEqual([]);
        expect((await checkedRead(client, browse + '&' + preview)).works).toEqual([]);
        await checkedRead(client, detail + '&' + preview, 404);
      }
    });
  }
  const saved = await checkedRead(owner, '');
  expect(saved.state.records).toHaveLength(types.length);
  expect(saved.state.records.every(r => r.visibility === 'private' && r.notes === note)).toBe(true);
});
