/** Checks the real app on a connected phone or emulator, on a made-up feed. Needs the debug build installed. Usage: node android/check.mjs [folder for screenshots] */
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { _android as android } from '@playwright/test';
import { build } from 'vite';
import { fileURLToPath } from 'node:url';

const APP = 'app.linkedincockpit';
const adbPath = join(process.env.ANDROID_HOME ?? join(homedir(), 'Library/Android/sdk'), 'platform-tools/adb');
const adb = (...args) => execFileSync(adbPath, args);
const shots = process.argv[2];
const shoot = (name) => shots && import('node:fs').then((fs) => fs.writeFileSync(join(shots, `${name}.png`), adb('exec-out', 'screencap', '-p')));
const { output } = (await build({ configFile: false, logLevel: 'silent', build: { write: false, minify: false, lib: { entry: fileURLToPath(new URL('../tests/fixtures.ts', import.meta.url)), formats: ['es'] } } }))[0];
const f = await import(`data:text/javascript,${encodeURIComponent(output[0].code)}`);
const posts = [
  { id: 'eng', name: 'Mira Kos', headline: 'Backend Engineer', text: 'Queues explained', reactions: '1,247', comments: '13' },
  { id: 'rec', name: 'Tom Hale', headline: 'Technical Recruiter @ Acme', text: 'We are hiring!', reactions: '4' },
  { id: 'ad', name: 'Brand', text: 'Buy now', page: true, promoted: 'Promoted' },
  { id: 'job', name: 'Ada Lin', headline: 'Engineer', text: 'We are hiring!<br>Role: Platform Engineer<br>Company: Northwind<br>Experience: 8+ years' },
  { id: 'vid', name: 'Vik Rao', headline: 'SRE', text: 'Watch', body: f.VIDEO },
  ...Array.from({ length: 6 }, (_, i) => ({ id: `n${i}`, name: `Person ${i}`, headline: 'Engineer', text: 'Hello' })),
];

adb('shell', 'am', 'force-stop', APP);
adb('shell', 'am', 'start', '-n', `${APP}/.MainActivity`);
await wait(13_000); // the panel loads after the first page shows, and pages opened later are not seen
const [device] = await android.devices();
const pageOf = async (part) => {
  for (let i = 0; i < 40; i++) {
    for (const view of device.webViews().filter((v) => v.pkg() === APP)) {
      const first = await view.page().catch(() => undefined);
      const page = first?.context().pages().find((p) => p.url().includes(part));
      if (page) return page;
    }
    await wait(250);
  }
  throw new Error(`No page with ${part}`);
};
const failed = [];
let panel;
let before;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${ok ? '' : JSON.stringify(detail)}`); if (!ok) failed.push(name); };
const until = async (read, ok) => { let v; for (let i = 0; i < 40; i++) { v = await read().catch((e) => e.message); if (ok(v)) return v; await wait(200); } return v; };
try {
  const feed = await pageOf('linkedin.com');
  console.log('real page:', new URL(feed.url()).pathname, await feed.evaluate(() => navigator.userAgent));
  // Start from the app's first settings, whatever was left on the phone, and put yours back at the end.
  panel = await pageOf('panel.html');
  before = await panel.evaluate(() => Cockpit.load());
  await panel.evaluate(() => Cockpit.save('{"hideAds":true}'));
  await panel.reload();
  // The app's own page, with a made-up answer from LinkedIn.
  await feed.route('https://www.linkedin.com/feed/', (route) => route.fulfill({ contentType: 'text/html', body: f.feedPage(posts) }));
  await feed.goto('https://www.linkedin.com/feed/');
  const visible = () => feed.evaluate(() => [...document.querySelectorAll('.card')].filter((c) => c.checkVisibility({ visibilityProperty: true })).map((c) => c.id.slice(1)));
  let now = await until(visible, (v) => v.length === posts.length - 1);
  check('hides the ad', now.length === posts.length - 1 && !now.includes('ad'), now);
  check('hides the profile box', await feed.evaluate(() => !document.querySelector('aside').checkVisibility()));
  check('may refresh at the top', await feed.evaluate(() => window.__linkedinCockpit.canRefresh()));
  await wait(1500);
  await shoot('feed');
  const [, h] = adb('shell', 'wm', 'size').toString().match(/\d+/g).map(Number);
  const dp = Number(adb('shell', 'wm', 'density').toString().match(/\d+/)[0]) / 160;
  adb('shell', 'input', 'tap', String(Math.round(40 * dp)), String(Math.round(h - (24 + 44) * dp)));
  await wait(1200);
  await until(() => panel.evaluate(() => document.querySelector('.live')?.textContent), (t) => /shown/.test(t));
  check('the panel counts posts', /10 of 11 posts shown/.test(await panel.evaluate(() => document.querySelector('.live').textContent)), await panel.evaluate(() => document.querySelector('.live').textContent));
  const press = (text) => panel.evaluate((t) => [...document.querySelectorAll('button')].find((b) => b.textContent === t).click(), text);
  const rows = () => panel.evaluate(() => [...document.querySelectorAll('.opening h3')].map((h) => h.textContent));
  const list = await until(rows, (v) => v.length > 0);
  check('lists the openings', list.length > 0, list);
  await shoot('openings');
  await press('Go to post');
  check('goes to the post, without the panel', (await until(() => panel.evaluate(() => Cockpit.isOpen()), (v) => v === false)) === false);
  await wait(600);
  adb('shell', 'input', 'tap', String(Math.round(40 * dp)), String(Math.round(h - (24 + 44) * dp)));
  await until(() => panel.evaluate(() => Cockpit.isOpen()), (v) => v === true);
  await press('Filters');
  await press('Hide recruiters');
  now = await until(visible, (v) => !v.includes('rec'));
  check('hides recruiters from the panel', !now.includes('rec') && now.includes('eng'), now);
  await wait(600);
  await shoot('panel');
  await feed.reload();
  now = await until(visible, (v) => v.length === posts.length - 2);
  check('remembers it after a reload', now.length === posts.length - 2 && !now.includes('rec'), now);
  await panel.evaluate(() => Cockpit.save(JSON.stringify({ hideAds: false, useFit: true, myYears: 2, myPlaces: 'Pune' })));
  now = await until(visible, (v) => v.length === posts.length - 1 && !v.includes('job'));
  check('hides a job that asks for more years', now.length === posts.length - 1 && !now.includes('job'), now);
  const mark = await until(() => feed.evaluate(() => getComputedStyle(document.querySelector('#prec'), '::after').content), (v) => v.includes('Not'));
  check('marks what a job post leaves out', mark === '"Not stated: years, place"', mark);
  adb('shell', 'input', 'keyevent', 'BACK');
} finally {
  if (before) await panel.evaluate((json) => Cockpit.save(json === 'null' ? '{}' : json), before).catch(() => console.log('Could not put your settings back.'));
  await wait(1000); // the app writes them down in the background
  await device.close();
}
process.exit(failed.length ? 1 : 0);
