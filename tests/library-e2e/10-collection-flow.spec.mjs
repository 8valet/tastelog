import { expect } from '@playwright/test';
import { emptyLibraryTest as test } from '../fixtures/empty-library.mjs';
import { suggestions } from '../fixtures/works.ts';
import { applyCommand, emptyState } from '../../lib/library/model.ts';

const button = (scope, name) => scope.getByRole('button', {name, exact:true});

async function ownerWriter(page, baseURL) {
  const api = page.request;
  const headers = { Origin: baseURL };
  expect((await api.post('/api/library/auth', {
    headers, data: {email:'owner@library.test', password:'library-test-password'},
  })).ok()).toBe(true);
  return async command => {
    const {revision} = await (await api.get('/api/library')).json();
    const response = await api.post('/api/library', {
      headers, data: {revision, requestId:crypto.randomUUID(), command},
    });
    expect(response.status(), await response.text()).toBe(200);
  };
}

test('Search can expand across statuses and every reset keeps the category and list', async ({page, baseURL}) => {
  const write = await ownerWriter(page, baseURL);
  const work = {...suggestions[0], title:'Lower Tide', id:'manual:lower-tide', poster:''};
  await write({op:'save', work, patch:{status:'backlog', visibility:'private'}});
  await write({op:'list',list:{id:'list:tides',name:'Tides',description:'',visibility:'private',workIds:[work.id]}});
  await page.goto('/admin/library?view=collection&type=movies&status=completed&q=Lower&sort=title&list=list%3Atides');
  await expect(page.getByText('No matching titles',{exact:true})).toBeVisible();
  await button(page, 'Show all statuses').click();
  await expect(button(page, work.title)).toBeVisible();
  await expect(page).toHaveURL(/q=Lower/);
  await expect(button(page, 'Sort by: Title A–Z')).toBeVisible();
  await page.setViewportSize({width:320, height:700});
  await expect(page.locator('.phone-toolbar')).toBeVisible();
  const poster = page.locator('.poster-item').filter({has:button(page, work.title)});
  const lettering = poster.locator('.cover-lettering');
  await expect(lettering).toBeVisible();
  const menu = await poster.locator('.work-shortcut').boundingBox();
  expect((await lettering.boundingBox()).y).toBeGreaterThan(menu.y + menu.height);
  await expect(button(page, 'Sort by: Title A–Z')).toBeVisible();
  await button(page, 'Reset filters').click();
  const checkReset = async () => {
    await expect(page).toHaveURL(url => url.searchParams.get('type') === 'movies' &&
      url.searchParams.get('list') === 'list:tides' && url.searchParams.get('status') === 'all' && !url.searchParams.has('q') && !url.searchParams.has('sort'));
    await expect(button(page, work.title)).toBeVisible();
  };
  await checkReset();
  await page.goBack();
  await expect(button(page, 'Sort by: Title A–Z')).toBeVisible();
  await button(page,'Filters').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('status')).toHaveText('1 matching title');
  await button(dialog, 'Reset filters').click();
  await button(dialog, 'Show results').click();
  await checkReset();
  await expect(button(page,'Filters')).toBeFocused();
  await button(page,'Search').click();
  await page.getByRole('searchbox').fill('Missing'.repeat(26));
  await page.getByRole('searchbox').press('Enter');
  await expect(page.getByText('No matching titles',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await button(page, 'Reset filters').click();
  await checkReset();
  await page.setViewportSize({width:1280,height:850});
  const count = page.locator('.results-count');
  const edit = button(page,'Edit multiple titles');
  await expect(page.locator('.collection-heading')).toBeVisible();
  await expect(count).toBeVisible();
  await expect(edit).toBeVisible();
  const [a,b] = await Promise.all([count.boundingBox(),edit.boundingBox()]);
  expect(Math.abs(a.y+a.height/2-b.y-b.height/2)).toBeLessThan(3);
});

function film(number, year = 2014) {
  return {...suggestions[0], id:'manual:shore-'+number, title:'Shore '+String(number).padStart(2,'0'), year, poster:''};
}
function watch(work, day, visibility) {
  return {op:'log', work, updateRating:false, event:{
    id:'event:'+work.id+':'+day, workId:work.id, date:'2025-01-'+String(day).padStart(2,'0'),
    visibility, review:visibility==='private'?'Never share this review':'Viewing '+day,
    kind:'watch', rating:null, spoiler:false, season:1, episodeFrom:null, episodeTo:null,
  }};
}
const save = work => ({op:'save', work, patch:{status:'completed',visibility:'public'}});

test('Owner and visitor filters reset pagination and keep exactly one release period', async ({page, browser, baseURL}) => {
  const write = await ownerWriter(page, baseURL);
  let state = emptyState();
  for (let i=1; i<=26; i++) {
    state = applyCommand(state, save(film(i, i===26 ? 2004 : 2014)), 'save-'+i);
  }
  await write({op:'restore',state});
  const guest = await browser.newPage({baseURL});
  try {
    for (const [tab,path] of [[page,'/admin/library'],[guest,'/library']]) {
      const base = {view:'collection',type:'movies',q:'Shore',sort:'title',status:'completed',genre:'Drama'};
      await tab.goto(path+'?'+new URLSearchParams({...base,year:'2014',page:'2'}));
      await tab.locator('.az-library[data-library-ready=true]').waitFor();
      await expect(tab.locator('.poster-title')).toHaveText(['Shore 25']);
      const select = async (name, value) => {
        await tab.getByRole('combobox',{name,exact:true}).click();
        await tab.getByRole('option',{name:value,exact:true}).click();
      };
      await tab.getByRole('button',{name:/^Filters/}).click();
      const dialog = tab.getByRole('dialog',{name:'Collection filters'});
      await select('Decade','2000s');
      await expect(dialog.getByRole('status')).toHaveText('1 matching title');
      expect(Object.fromEntries(new URL(tab.url()).searchParams)).toEqual({...base,decade:'2000'});
      await select('Release year','2014');
      await expect(dialog.getByRole('status')).toHaveText('25 matching titles');
      expect(Object.fromEntries(new URL(tab.url()).searchParams)).toEqual({...base,year:'2014'});
      await button(dialog,'Show results').click();
      await expect(tab.locator('.poster-title').first()).toHaveText('Shore 01');
      await tab.goBack();
      await expect(tab.locator('.poster-title')).toHaveText(['Shore 26']);
      await tab.goBack();
      await expect(tab.locator('.poster-title')).toHaveText(['Shore 25']);
    }
  } finally { await guest.close(); }
});

test('Paging a filtered diary stays on the diary for both owner and visitor', async ({page, browser, baseURL}) => {
  const write = await ownerWriter(page, baseURL);
  const work = film(1);
  let state = applyCommand(emptyState(), save(work), 'save-film');
  for (let day=1; day<=31; day++) state = applyCommand(state, watch(work,day,'public'), 'watch-'+day);
  await write({op:'restore',state});
  const guest = await browser.newPage({baseURL});
  try {
    for (const [tab,path] of [[page,'/admin/library'],[guest,'/library']]) {
      const filters = {view:'diary',type:'movies',q:'Shore',from:'2025-01-01',to:'2025-01-31'};
      await tab.goto(path+'?'+new URLSearchParams(filters));
      await tab.locator('.az-library[data-library-ready=true]').waitFor();
      const pages = tab.getByRole('navigation',{name:'Diary pages'});
      await button(pages,'Next').click();
      await expect(pages).toContainText('Page 2 of 2');
      await expect(tab.locator('.diary-entry')).toHaveCount(1);
      await expect(tab.locator('.diary-entry')).toContainText('Viewing 1');
      expect(Object.fromEntries(new URL(tab.url()).searchParams)).toEqual({...filters,page:'2'});
      await tab.goBack();
      await expect(pages).toContainText('Page 1 of 2');
      await expect(tab.locator('.diary-entry')).toHaveCount(30);
      expect(Object.fromEntries(new URL(tab.url()).searchParams)).toEqual(filters);
    }
  } finally { await guest.close(); }
});

test('The shared shelf follows private watch order and drops removed or unshared titles', async ({page, browser, baseURL}) => {
  const write = await ownerWriter(page, baseURL);
  const older = film(1), newer = film(2);
  // Save the older watch last so ordering by public update time would be wrong.
  for (const [work,day] of [[newer,22],[older,11]]) {
    await write(save(work));
    await write(watch(work,day,'private'));
  }
  const guest = await browser.newPage({baseURL});
  try {
    await page.goto('/admin/library');
    await guest.goto('/library');
    const shelf = tab => tab.locator('.home-flow .poster-title');
    await expect(shelf(page)).toHaveText([newer.title,older.title]);
    await expect(shelf(guest)).toHaveText([newer.title,older.title]);
    const readPublic = async () => (await (await guest.request.get('/api/library')).json()).state;
    const shared = await readPublic();
    expect(shared.overview.movies.workIds).toEqual([newer.id,older.id]);
    expect(shared.events).toEqual([]);
    expect(JSON.stringify(shared)).not.toContain('Never share this review');
    await write({op:'remove',workId:newer.id,restore:false});
    await guest.reload();
    await expect(shelf(guest)).toHaveText([older.title]);
    await write({op:'edit',workId:older.id,patch:{visibility:'private'}});
    await guest.reload();
    await expect(shelf(guest)).toHaveCount(0);
    const revoked = await readPublic();
    expect(revoked.overview.movies.workIds).toEqual([]);
    expect(revoked.works).toEqual([]);
  } finally { await guest.close(); }
});
