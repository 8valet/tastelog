import { test, expect } from '@playwright/test';
import { suggestions } from '../fixtures/works.ts';

const headers = { Origin: 'http://localhost:3211' };
const read = async request => (await (await request.get('/api/library')).json());
async function write(request, command) {
  const { revision } = await read(request);
  const response = await request.post('/api/library', { headers, data: { revision, command, requestId: crypto.randomUUID() } });
  expect(response.status(), await response.text()).toBe(200);
}
async function clickSave(page, name) {
  const saved = page.waitForResponse(r => r.url().endsWith('/api/library') && r.request().method() === 'POST');
  await page.getByRole('button', { name, exact:true }).click();
  expect((await saved).ok()).toBe(true);
  await expect(page.getByText('Saving…',{exact:true})).toHaveCount(0);
}

test('drafts stay private across reloads, shelf choices are explicit and revoked pins stay gone', async ({ page, browser, request }) => {
  for (const password of ['library-test-password','new-isolated-password']) {
    const response = await page.request.post('/api/library/auth', { headers, data:{email:'owner@library.test',password} });
    if (response.ok()) break;
  }
  const original = (await read(page.request)).state;
  const guest = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  try {
    await write(page.request, {op:'restore', state:{works:[],records:[],events:[],lists:[],applied:[]}});
    const works = ['The Paper Observatory', 'Clockwork Garden', 'The Long Weekend', 'List only'].map((title,i) => ({
      ...suggestions[0], title, id:'manual:profile'+i, type:['movies','games','comics','tv'][i], poster:'',
    }));
    for (const [i, work] of works.entries()) await write(page.request, { op:'save', work, patch:{
      visibility:i===3?'private':'public', status:i===1?'active':'completed', notes:'UNSHARED_NOTE',
    }});
    await write(page.request, {op:'list',list:{id:'list:places',name:'Places I keep coming back to',description:'',visibility:'public',workIds:works.map(w=>w.id)}});
    await page.goto('/admin/library?view=settings');
    await page.getByLabel('Display name',{exact:true}).fill('Mira’s library');
    const bio = page.getByRole('textbox',{name:'Introduction',exact:true});
    await bio.fill('NEVER_VISIBLE_DRAFT');
    await page.getByRole('button',{name:'moon',exact:true}).click();
    await page.locator('#profile').getByRole('button',{name:'Sage',exact:true}).click();
    await clickSave(page,'Save privately');
    await page.reload();
    await expect(bio).toHaveValue('NEVER_VISIBLE_DRAFT');
    async function publicPage() {
      const response = await guest.goto('/library');
      expect(await response.text()).not.toMatch(/NEVER_VISIBLE_DRAFT|UNSHARED_NOTE/);
      const snapshot = await read(request);
      expect(JSON.stringify(snapshot)).not.toMatch(/NEVER_VISIBLE_DRAFT|UNSHARED_NOTE/);
      return snapshot.state;
    }
    expect((await publicPage()).publishedProfile).toBeUndefined();
    await bio.fill('A few worlds I keep returning to.');
    await clickSave(page,'Publish profile');
    await bio.fill('NEVER_VISIBLE_DRAFT');
    await clickSave(page,'Save privately');
    const shared = await publicPage();
    expect(shared.publishedProfile.bio).toBe('A few worlds I keep returning to.');
    await expect(guest.locator('meta[property="og:title"]')).toHaveAttribute('content','Mira’s library');
    await expect(guest.locator('meta[property="og:description"]')).toHaveAttribute('content',shared.publishedProfile.bio);
    await expect(guest.locator('.az-library')).toHaveAttribute('data-accent','sage');
    await expect(guest.getByRole('region',{name:'Right now'})).toHaveCount(0);
    await page.getByRole('combobox',{name:'Public list',exact:true}).click();
    await page.getByRole('option',{name:'Places I keep coming back to'}).click();
    const choices = page.getByRole('group',{name:'Featured titles'});
    await expect(choices.getByText(/List only/)).toHaveCount(0);
    for (const work of works.slice(0,3)) await choices.getByRole('checkbox',{name:new RegExp(work.title)}).check();
    await choices.getByRole('button',{name:/Move Clockwork Garden.*up/}).click();
    await page.getByLabel('Public caption').fill('I still open Clockwork Garden once a year just to walk through the greenhouse.');
    await page.getByRole('group',{name:'Active titles'}).getByRole('checkbox').check();
    await clickSave(page,'Publish shelves');
    await publicPage();
    const shelf = guest.getByRole('region',{name:'Featured shelf'});
    await expect(shelf.locator('.poster-title')).toHaveText([works[1].title,works[0].title,works[2].title]);
    await expect(guest.getByRole('region',{name:'Right now'}).locator('.poster-title')).toHaveText([works[1].title]);
    await guest.screenshot({path:'work/review/public-1280.png'});
    for (const width of [390,320]) {
      await guest.setViewportSize({width,height:844});
      expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await guest.screenshot({path:'work/review/public-'+width+'.png'});
    }
    await page.goto('/library?preview=visitor');
    await expect(page.getByRole('region',{name:'Featured shelf'}).locator('.poster-title')).toHaveText([works[1].title,works[0].title,works[2].title]);
    await write(page.request,{op:'remove',workId:works[1].id,restore:false});
    await publicPage();
    await expect(shelf.locator('.poster-title')).toHaveText([works[0].title,works[2].title]);
    await expect(guest.getByRole('region',{name:'Right now'})).toHaveCount(0);
    await page.goto('/admin/library?view=settings');
    await page.setViewportSize({width:320,height:740});
    await page.getByLabel('Display name',{exact:true}).fill('月'.repeat(60));
    await bio.fill('L'.repeat(280));
    await clickSave(page,'Publish profile');
    await publicPage();
    await expect(guest.locator('h1')).toHaveText('月'.repeat(60));
    for (const tab of [guest,page]) expect(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await clickSave(page,'Unpublish profile');
    expect((await publicPage()).publishedProfile).toBeUndefined();
    await expect(guest.locator('meta[property="og:title"]')).not.toHaveAttribute('content','Mira’s library');
    await expect(shelf).toHaveCount(0);
  } finally {
    await guest.close();
    await write(page.request,{op:'restore', state:original});
  }
});

test('Bookshelf starts monochrome and owner and visitor layouts stay independent', async ({ page, browser }) => {
  async function reviewLayout(tab, name) {
    const viewport = tab.viewportSize();
    for (const width of [1280,390,320]) {
      await tab.setViewportSize({width, height:width === 1280 ? 870 : 844});
      expect(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await tab.screenshot({path:'work/review/' + name + (width === 1280 ? '' : '-' + width) + '.png',
        style:'nextjs-portal { display:none !important }'});
    }
    await tab.setViewportSize(viewport);
  }
  for (const password of ['library-test-password','new-isolated-password']) {
    if ((await page.request.post('/api/library/auth', { headers, data: { email:'owner@library.test', password } })).ok()) break;
  }
  const original = (await read(page.request)).state;
  const guest = await browser.newPage();
  try {
    await write(page.request, { op:'restore', state:{works:[],records:[],events:[],lists:[],applied:[]} });
    for (const [i,title] of ['Signal Fire','After Blue','Night Line','Paper Moons','Winter Pines','Red Shift'].entries()) {
      const work = { ...suggestions[0], title, id:'manual:layout'+i, poster:'', type:i===3?'comics':'movies' };
      await write(page.request,{op:'save',work,patch:{status:'completed',favorite:i+1,rating:i%2 ? 4 : 5,visibility:'public',notes:'SECRET NOTE'}});
      await write(page.request,{op:'log',work,updateRating:false,event:{id:'event:layout'+i,workId:work.id,
        date:'2026-12-1'+i,rating:4,review:i===4?'SECRET SPOILER':'My winter pick',spoiler:i===4,
        visibility:'public',kind:i===3?'completion':'watch',episodeFrom:null,episodeTo:null,season:1}});
    }
    const library = guest.locator('.az-library');
    await guest.goto('/library');
    await expect(library).toHaveAttribute('data-layout','bookshelf');
    await expect(library).toHaveCSS('background-color','rgb(7, 8, 9)');
    await expect(library).toHaveAttribute('data-accent','monochrome');
    await expect(guest.getByRole('region',{name:'All-time favorites'}).locator('.poster-title')).toHaveCount(5);
    await expect(guest.locator('.home-flow .poster-title')).toHaveText(['Signal Fire','After Blue','Night Line','Paper Moons','Winter Pines','Red Shift']);
    await reviewLayout(guest,'bookshelf');
    await page.goto('/admin/library?view=settings');
    const workspace = page.locator('#workspace'), profile = page.locator('#profile');
    await expect(workspace.getByRole('button',{name:'Bookshelf Favorites and cover shelves',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(workspace.getByRole('button',{name:'Monochrome',exact:true})).toHaveAttribute('aria-pressed','true');
    await reviewLayout(page,'appearance');
    await workspace.getByRole('button',{name:'Journal Diary entries grouped by activity',exact:true}).click();
    await workspace.getByRole('button',{name:'Lilac',exact:true}).click();
    await clickSave(page,'Save workspace');
    await profile.getByLabel('Display name').fill('Mira’s library');
    await profile.getByRole('button',{name:'Spotlight A featured title above your shelves',exact:true}).click();
    await clickSave(page,'Save privately');
    await guest.reload();
    await expect(library).toHaveAttribute('data-layout','bookshelf');
    await clickSave(page,'Publish profile');
    await guest.reload();
    await expect(library).toHaveAttribute('data-layout','spotlight');
    await expect(library).toHaveAttribute('data-accent','monochrome');
    const hero = guest.getByRole('region',{name:'Spotlight'});
    await expect(hero).toContainText('Signal Fire');
    await hero.getByRole('button',{name:'Feature After Blue'}).click();
    await expect(hero).toContainText('After Blue');
    await reviewLayout(guest,'spotlight');
    await page.goto('/admin/library');
    await expect(page.locator('.az-library')).toHaveAttribute('data-accent','lilac');
    await expect(page.locator('.az-library')).toHaveAttribute('data-layout','journal');
    const journal = page.getByRole('region',{name:'Recent diary'});
    await expect(journal).toContainText('My winter pick');
    await expect(journal).not.toContainText('SECRET SPOILER');
    await reviewLayout(page,'journal');
    await journal.getByRole('button',{name:/Read/}).click();
    await expect(journal).toContainText('Paper Moons');
    await expect(journal).not.toContainText('After Blue');
    await write(page.request,{ op:'profile-publish', profile:{ name:'Mira', bio:'', layout:'journal', visibleTypes:['movies'] } });
    await guest.goto('/library?view=diary');
    await expect(guest.getByRole('button',{name:'Paper Moons'})).toHaveCount(0);
    await guest.goto('/library?view=diary&type=comics');
    await expect(guest.getByRole('button',{name:'Paper Moons'})).toBeVisible();
    await expect(guest.getByRole('combobox',{name:'Diary category'})).toContainText('Manga & Comics');
    await guest.goto('/library');
    await expect(guest.getByRole('region',{name:'Recent diary'})).not.toContainText('Paper Moons');
    for (const tab of [guest,page]) {
      await tab.setViewportSize({width:320,height:760});
      expect(await tab.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  } finally {
    await guest.close();
    await write(page.request,{op:'restore',state:original});
  }
});
