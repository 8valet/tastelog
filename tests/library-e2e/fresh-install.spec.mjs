import { expect } from '@playwright/test';
import { emptyLibraryTest as test } from '../fixtures/empty-library.mjs';

test('fresh installation adds its first manual title with no catalog credentials or starter picks', async ({ page, browser, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin/library');
  await page.getByLabel('Email', { exact: true }).fill('owner@library.test');
  await page.getByLabel('Password', { exact: true }).fill('library-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible();
  await expect(page.locator('main .library-stats, main .sidebar')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Pick for me' })).toHaveCount(0);
  const initial = await (await page.request.get('/api/library')).json();
  expect(initial.state.works).toEqual([]);
  const welcome = page.getByRole('region', { name: 'Start your library' });
  await expect(welcome).toBeVisible();
  await expect(welcome.getByRole('link', { name: 'Catalog settings' })).toHaveAttribute('href', /view=settings/);
  await page.screenshot({ path: 'work/review/first-390.png' });
  await welcome.getByRole('button', { name: 'Add your first title' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Title', { exact: true })).toBeInViewport();
  await page.keyboard.press('Escape');
  const first = welcome.getByRole('button', { name: 'Add your first title' });
  await expect(first).toBeFocused();
  await first.click();
  await expect(dialog.locator('.search-results')).toHaveCount(0);

  await dialog.getByLabel('Title', { exact: true }).fill('A First Evening');
  await dialog.getByLabel('Release year (optional)', { exact: true }).fill('2025');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await dialog.getByRole('button', { name: 'Save entry', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const saved = page.getByRole('button', { name: 'A First Evening', exact: true });
  await expect(saved).toBeVisible();
  await expect(saved).toBeFocused();
  await expect(page.locator('.toast .saved-label')).toHaveText('Saved · Plan to watch · Private');
  await page.getByRole('button', { name: 'Dismiss notification' }).click();
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(saved).toBeVisible();
  await expect(welcome).toHaveCount(0);
  const current = await (await page.request.get('/api/library')).json();
  expect(current.state.works[0].title).toBe('A First Evening');
  expect(current.state.records[0].visibility).toBe('private');
  expect(current.state.records[0].status).toBe('backlog');
  expect(current.state.records[0].rating).toBeNull();
  expect(current.state.events).toEqual([]);
  const anonymous = await browser.newContext();
  try {
    const response = await anonymous.request.get(baseURL + '/api/library');
    expect(response.ok()).toBe(true);
    expect((await response.json()).state.works).toEqual([]);
  } finally {
    await anonymous.close();
  }
});

// The optional mocked provider run also enables the games catalog. Intercept
// the browser request here so the outage test never contacts a provider.
if (process.env.LIBRARY_STEAM_FIXTURES === '1') {
  test('a phone keeps the search text and saves privately through a catalog outage', async ({ page }) => {
    await page.setViewportSize({width:390,height:844});
    await page.route('**/api/library/catalog?**', route => route.fulfill({ status:503, json:{error:'Offline'} }));
    await page.goto('/admin/library');
    await page.getByLabel('Email',{exact:true}).fill('owner@library.test');
    await page.getByLabel('Password',{exact:true}).fill('library-test-password');
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.getByRole('button',{name:'Add your first title'}).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox',{name:'Category'}).click();
    await page.getByRole('option',{name:'Games'}).click();
    await dialog.getByLabel('Find a title').fill('Offline Gardens');
    await dialog.getByRole('button',{name:'Search catalog'}).click();
    await expect(dialog.getByLabel('Title',{exact:true})).toHaveValue('Offline Gardens');
    await dialog.getByRole('button',{name:'Continue',exact:true}).click();
    await dialog.getByRole('button',{name:'Save entry'}).click();
    await expect(page.getByRole('button',{name:'Offline Gardens',exact:true})).toBeFocused();
    await page.reload();
    await expect(page.getByRole('button',{name:'Offline Gardens',exact:true})).toBeVisible();
    const current = await (await page.request.get('/api/library')).json();
    expect(current.state.records[0].visibility).toBe('private');
    expect(current.state.works[0].provider).toBe('manual');
  });
}
