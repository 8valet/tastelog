import {openEditor} from '../fixtures/editor.mjs';
import { test, expect } from '@playwright/test';
import axe from 'axe-core';
import { applyCommand, emptyState } from '../../lib/library/model.ts';

test('rating controls and missing-cover roulette state keep accessible names and semantics', async ({ page }) => {
  const originHeader = 'http://localhost:3211';
  let loggedIn = false;
  for (const password of ['new-isolated-password', 'library-test-password']) {
    const response = await page.request.post('/api/library/auth', { headers: { Origin: originHeader }, data: { email: 'owner@library.test', password } });
    if (response.ok()) { loggedIn = true; break; }
  }
  expect(loggedIn).toBe(true);
  const original = (await (await page.request.get('/api/library')).json()).state;
  const restore = async state => {
    const { revision } = await (await page.request.get('/api/library')).json();
    const response = await page.request.post('/api/library', {
      headers: { Origin: originHeader },
      data: { revision, requestId: crypto.randomUUID(), command: { op: 'restore', state } },
    });
    expect(response.status()).toBe(200);
  };
  const work = { id: 'manual:a11y-sample', type: 'movies', title: 'Accessible sample', year: 2026, poster: '', genres: [], episodes: null, seasons: null, summary: '', provider: 'manual', providerId: '', sourceUrl: '' };
  const fixture = applyCommand(emptyState(), { op: 'save', work, patch: { status: 'backlog', visibility: 'private' } }, crypto.randomUUID());
  try {
    const long = { ...work, id:'manual:missing', title:'Nightfall'.repeat(50), poster:'/library/missing-art-test.svg' };
    const both = applyCommand(fixture, { op:'save', work:long, patch:{ status:'completed' } }, crypto.randomUUID());
    await restore(both);
    await page.route('**/library/missing-art-test.svg', route => route.abort());
    await page.setViewportSize({width:320,height:740});
    for (const mode of ['list','posters']) {
      await page.goto('/admin/library?view=collection&status=all&viewMode='+mode);
      const item = page.getByRole('button',{name:new RegExp(long.title)});
      await expect(item.locator('.missing-cover')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.setViewportSize({width:1280,height:900});
    await page.goto('/admin/library?view=collection&status=all');
    await expect(page.getByRole('button',{name:work.title,exact:true}).locator('.poster-frame .missing-cover')).toContainText(work.title);
    await page.getByRole('button', { name: /^Filters/ }).click();
    await expect(page.getByRole('button', { name: 'Rating Any rating', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.addScriptTag({ content: axe.source });
    const naming = await page.evaluate(async () => window.axe.run(document, { runOnly: { type: 'rule', values: ['label-content-name-mismatch'] } }));
    expect(naming.violations).toEqual([]);

    await openEditor(page,page.getByRole('button', { name: 'Accessible sample', exact: true }));
    const slider = page.getByRole('slider', { name: 'My current rating', exact: true });
    await expect(slider.locator('button')).toHaveCount(0);
    const fourth = slider.locator('.rating-star').nth(3);
    await fourth.click({ position: { x: 6, y: 15 } });
    await expect(slider).toHaveAttribute('aria-valuenow', '3.5');
    await fourth.click({ position: { x: 26, y: 15 } });
    await expect(slider).toHaveAttribute('aria-valuenow', '4');
    await slider.press('ArrowLeft');
    await expect(slider).toHaveAttribute('aria-valuenow', '3.5');
    await slider.press('Delete');
    await expect(slider).toHaveAttribute('aria-valuetext', 'Unrated');
    const nesting = await page.evaluate(async () => window.axe.run(document, { runOnly: { type: 'rule', values: ['nested-interactive'] } }));
    expect(nesting.violations).toEqual([]);
    await page.getByRole('button', { name: 'Close', exact: true }).click();

    await page.getByRole('button', { name: 'Pick for me', exact: true }).click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: 'Spin', exact: true }).press('Enter');
    await expect(page.locator('.roulette-result h3')).toHaveText(work.title);
    const missingCover = page.locator('.roulette-poster .missing-cover').first();
    await expect(missingCover).toBeVisible();
    const contrast = await page.evaluate(async () => window.axe.run(document.querySelector('.roulette-poster .missing-cover')?.closest('.roulette-poster'), { runOnly: { type: 'rule', values: ['color-contrast'] } }));
    expect(contrast.violations).toEqual([]);
  } finally {
    await restore(original);
  }
});
