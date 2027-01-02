import { spawn } from 'node:child_process';
import { mkdir, copyFile, rm } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const baseURL = 'http://localhost:3211';
if (await fetch(baseURL+'/admin/library',{signal:AbortSignal.timeout(2000)}).then(()=>true,()=>false)) {
  throw new Error('Run the demo separately from the browser suite. The test port is in use.');
}
const server = spawn(process.execPath, ['scripts/library-test-server.mjs'], { stdio: 'inherit', windowsHide: true });
let browser;
let context;
let page;
let stopped = false;
const stop = async () => {
  if (stopped) return;
  stopped = true;
  await context?.close().catch(() => {});
  await browser?.close().catch(() => {});
  server.kill();
};
process.once('SIGINT', () => void stop());
process.once('SIGTERM', () => void stop());

const waitForServer = async () => {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Demo server exited with code ${server.exitCode}`);
    try { if ((await fetch(`${baseURL}/admin/library`)).ok) return; } catch {}
    await delay(500);
  }
  throw new Error('Demo server did not become ready within two minutes');
};

try {
  await waitForServer();
  await mkdir('docs/screenshots', { recursive: true });
  await mkdir('work/demo', { recursive: true });
  browser = await chromium.launch({ headless: true });
  context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  page = await context.newPage();
  await page.route('**/*', route => new URL(route.request().url()).origin===baseURL ? route.continue() : route.abort());
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto(`${baseURL}/admin/library`);
  await page.getByLabel('Email', { exact: true }).fill('owner@library.test');
  await page.getByLabel('Password', { exact: true }).fill('library-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Settings', exact: true }).waitFor();

  const capture=async(name)=>{
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:'docs/screenshots/'+name+'.png',fullPage:name==='welcome',style:'nextjs-portal{display:none!important}'});
  };
  const button=name=>page.getByRole('button',{name,exact:true});
  const welcome=page.getByRole('region',{name:'Start your library'});
  await welcome.waitFor();
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await capture('welcome');
  for(const name of ['Books','Music','Manga & Comics']){
    const category=welcome.getByRole('button',{name,exact:true});
    const saved=page.waitForResponse(r=>r.url()===baseURL+'/api/library'&&r.request().method()==='POST');
    await category.click();
    if(!(await saved).ok())throw new Error('Could not enable '+name);
    await welcome.locator('fieldset[aria-busy="false"]').waitFor();
  }
  await welcome.getByText('Try a sample library',{exact:true}).click();
  await button('Add private samples').click();
  await page.getByText('Private samples added.',{exact:true}).waitFor();
  const snapshot=await (await page.request.get(baseURL+'/api/library')).json();
  if(snapshot.state.works.length!==7||snapshot.state.records.some(r=>r.visibility!=='private')){
    throw new Error('The recording requires seven private fictional titles.');
  }
  await page.goto(baseURL+'/admin/library');
  await page.locator('.az-library[data-library-ready="true"]').waitFor();
  await page.addStyleTag({content:'nextjs-portal{display:none!important}'});
  await page.setViewportSize({width:390,height:1000});
  await page.locator('.phone-dock').waitFor();
  await capture('phone');
  await page.setViewportSize({width:1440,height:1216});
  await page.locator('.masthead').waitFor();
  await capture('overview');
  await page.setViewportSize({width:1440,height:900});
  await page.emulateMedia({reducedMotion:'no-preference'});

  const videoPath = 'work/demo/tastelog-demo.webm';
  const frames = [];
  let lastFrameAt = 0;
  await page.screencast.start({ path: videoPath, size: { width: 1440, height: 900 }, onFrame: ({ data }) => {
    const now = Date.now();
    if (now - lastFrameAt >= 250) { frames.push(Buffer.from(data)); lastFrameAt = now; }
  } });
  await page.waitForTimeout(900);
  await button('Search library').click();
  const search=page.getByRole('searchbox',{name:'Search all categories'});
  await search.fill('Moon Library');
  await page.waitForTimeout(850);
  await search.press('Enter');
  await page.getByRole('heading',{name:'Quiet Satellites',exact:true}).first().waitFor();
  await page.waitForTimeout(1300);
  await capture('title');
  await page.goBack();
  await button('Pick for me').first().click();
  await page.waitForTimeout(600);
  await capture('roulette');
  await page.waitForTimeout(800);
  await button('Spin').click();
  await page.getByRole('status').getByRole('heading').waitFor({ timeout: 12000 });
  await page.waitForTimeout(1200);
  await page.screencast.stop();
  await context.close();
  context = undefined;
  await browser.close();
  browser = undefined;

  if (frames.length < 2) throw new Error('The browser recording did not capture enough frames to create a GIF.');
  const gifWidth = 960, gifHeight = 600;
  const convertedFrames = await Promise.all(frames.map(frame => sharp(frame).resize(gifWidth, gifHeight, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
  const pixels = Buffer.concat(convertedFrames.map(frame => frame.data));
  await copyFile(videoPath, 'docs/demo.webm');
  await sharp(pixels, { raw: { width: gifWidth, height: gifHeight * convertedFrames.length, channels: 3, pageHeight: gifHeight } })
    .gif({ delay: Array(convertedFrames.length).fill(250), loop: 0, colours: 160, effort: 7 })
    .toFile('docs/demo.gif');
  await rm('work/demo', { recursive: true, force: true });
  if (errors.length) throw new Error(`Browser errors during recording: ${errors.join('; ')}`);
  console.log('Created docs/demo.gif, docs/demo.webm, and refreshed screenshots with an isolated disposable library.');
} finally {
  await stop();
}
