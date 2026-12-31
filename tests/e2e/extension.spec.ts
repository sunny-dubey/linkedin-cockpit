import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { ARTICLE, BIG_PICTURE, DOCUMENT, EVENT, feedPage, JOB, LINK, PICTURE, REPOST, repostBy, searchPage, VIDEO, type FakePost } from '../fixtures';

const POSTS: FakePost[] = [
  { id: 'eng', name: 'Mira', text: 'Queues explained', reactions: '1,247', comments: '13', comment: 'Recruiter here' },
  { id: 'rec', name: 'Tom', text: 'Roles open', headline: 'Technical Recruiter @ Acme', reactions: '4' },
  { id: 'ad', name: 'Brand', text: 'Buy now', page: true, promoted: 'Promoted', body: LINK },
  { id: 'adp', name: 'Ann', text: 'Try us', promoted: 'Promoted by Brand®' },
  { id: 'sug', name: 'Someone', text: '', headline: 'CEO', suggestion: true },
  { id: 'act', name: 'Lee', text: 'Hot take', why: 'likes this', degree: '3rd+' },
  { id: 'rep', name: 'Joe', text: 'Worth reading', body: REPOST, degree: '1st' },
  { id: 'pic', name: 'Pia', text: 'Look', body: PICTURE, degree: 'Following' },
  { id: 'big', name: 'Bea', text: 'Look closer', body: BIG_PICTURE },
  { id: 'vid', name: 'Vik', text: 'Watch', body: VIDEO, age: '1w' },
  { id: 'doc', name: 'Dee', text: 'Slides', body: DOCUMENT },
  { id: 'lnk', name: 'Lin', text: 'Read this', body: LINK },
  { id: 'inl', name: 'Ira', text: 'See <a href="https://lnkd.in/x">lnkd.in/x</a>' },
  { id: 'art', name: 'Art', text: 'New issue', body: ARTICLE },
  { id: 'job', name: 'Jo', text: 'We hire', body: JOB },
  { id: 'evt', name: 'Eve', text: 'Join', body: EVENT },
  { id: 'pag', name: 'Page', text: 'News', page: true },
  { id: 'me', name: 'Me', text: 'My own', headline: 'Recruiter' },
];
const NOT_POSTS = ['ad', 'adp', 'sug'];
const ALL = POSTS.map((p) => p.id).filter((id) => !NOT_POSTS.includes(id));

let context: BrowserContext;
let page: Page;
let html = '';
const extension = resolve('.output/chrome-mv3');
const worker = async () => context.serviceWorkers()[0] ?? context.waitForEvent('serviceworker');
/** With ads hidden, which is off unless you turn it on. */
const set = async (settings: object) => (await worker()).evaluate((s) => (globalThis as any).chrome.storage.local.set({ settings: s }), { hideAds: true, ...settings });
const visible = () => page.locator('.card:visible').evaluateAll((all) => all.filter((c) => getComputedStyle(c).visibility === 'visible').map((c) => c.id.slice(1)));
const without = (...ids: string[]) => ALL.filter((id) => !ids.includes(id));

test.beforeEach(async () => {
  context = await chromium.launchPersistentContext('', { channel: 'chromium', args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] });
  await context.route('**/*', (route) => (route.request().url().startsWith('https://www.linkedin.com/') ? route.fulfill({ contentType: 'text/html', body: html }) : route.request().url().startsWith('http') ? route.abort() : route.continue()));
  html = feedPage(POSTS);
  page = await context.newPage();
});
test.afterEach(() => context.close());
const start = async (settings: object = {}) => {
  await (await worker()).evaluate((s) => (globalThis as any).chrome.storage.local.set({ agreed: 2, settings: s }), { hideAds: true, ...settings });
  await page.goto('https://www.linkedin.com/feed/');
};

test('does nothing until you agree, and then starts without a reload', async () => {
  await worker();
  await page.goto('https://www.linkedin.com/feed/');
  await page.waitForTimeout(400);
  expect(await visible()).toHaveLength(POSTS.length);
  await (await worker()).evaluate(() => (globalThis as any).chrome.storage.local.set({ agreed: true, settings: { hideAds: true } })); // agreed to an older version
  await page.waitForTimeout(400);
  expect(await visible()).toHaveLength(POSTS.length);
  await (await worker()).evaluate(() => (globalThis as any).chrome.storage.local.set({ agreed: 2 }));
  await expect.poll(visible).toEqual(ALL);
});

test('hides ads and suggestions from the start, and never draws them', async () => {
  await start();
  await expect.poll(visible).toEqual(ALL);
  const seen = await page.evaluate(() => [...(window as any).seen]);
  for (const id of NOT_POSTS) expect(seen).not.toContain(`p${id}`);
});

test('filters by headline, activity, person and age', async () => {
  await start({ recruiters: 'hide' });
  await expect.poll(visible).toEqual(without('rec')); // your own post stays, and a comment does not count
  await set({ onlyHiring: true });
  await expect.poll(visible).toEqual(['job', 'me']);
  await set({ recruiters: 'only' });
  await expect.poll(visible).toEqual(['rec', 'me']);
  await set({ hideActivity: true });
  await expect.poll(visible).toEqual(without('act'));
  await set({ maxAgeMinutes: 1440 });
  await expect.poll(visible).toEqual(without('vid'));
  await set({ minReactions: 1000 });
  await expect.poll(visible).toEqual(['eng', 'me']);
  await set({ useWords: true, wordsOnly: 'queue' });
  await expect.poll(visible).toEqual(['eng', 'me']);
  await set({ useWords: true, wordsHide: 'more' }); // the "… more" button is not part of a post
  await expect.poll(visible).toEqual(ALL);
});

test('tells the post types apart', async () => {
  const none = { text: false, image: false, video: false, document: false, link: false, job: false, repost: false };
  await start();
  for (const [type, ids] of Object.entries({ image: ['pic', 'big'], video: ['vid'], document: ['doc'], link: ['lnk', 'inl', 'art', 'evt'], job: ['job'], repost: ['rep'], text: ['eng', 'rec', 'act', 'pag'] })) {
    await set({ types: { ...none, [type]: true } });
    await expect.poll(visible, type).toEqual([...ids, 'me']);
  }
});

test('reads unusual posts right', async () => {
  const caption = 'More: <a href="https://lnkd.in/x">lnkd.in/x</a>';
  html = feedPage([
    { id: '3d', name: 'A', text: 'x', headline: '3D Artist', age: '1w' },
    { id: 'promo', name: 'B', text: 'x', headline: 'Promoted to Staff Engineer' },
    { id: 'off', name: 'C', text: 'x', noComments: true, reactions: '80' },
    { id: 'bold', name: 'D', text: 'x', headline: '𝗧𝗲𝗰𝗵𝗻𝗶𝗰𝗮𝗹 𝗥𝗲𝗰𝗿𝘂𝗶𝘁𝗲𝗿' },
    { id: 'vlink', name: 'E', text: caption, body: VIDEO },
    { id: 'plink', name: 'F', text: caption, body: PICTURE },
    { id: 'replink', name: 'G', text: caption, body: REPOST },
    { id: 'nohead', name: 'H', text: 'x', headline: '' },
    { id: 'lines', name: 'I', text: 'Backend<br>Bangalore' },
    { id: 'pagerec', name: 'Recruiter Ltd', text: 'x', page: true },
  ]);
  const all = ['3d', 'promo', 'off', 'bold', 'vlink', 'plink', 'replink', 'nohead', 'lines', 'pagerec'];
  const but = (...ids: string[]) => all.filter((id) => !ids.includes(id));
  await start();
  await expect.poll(visible).toEqual(all);
  await set({ recruiters: 'hide' });
  await expect.poll(visible).toEqual(but('bold'));
  await set({ maxAgeMinutes: 1440 });
  await expect.poll(visible).toEqual(but('3d'));
  await set({ useHeadline: true, headlineHide: 'artist, promoted' });
  await expect.poll(visible).toEqual(but('3d', 'promo'));
  await set({ useWords: true, wordsOnly: 'bangalore' });
  await expect.poll(visible).toEqual(['lines']);
  await set({ types: { video: false } });
  await expect.poll(visible).toEqual(but('vlink'));
  await set({ types: { image: false } });
  await expect.poll(visible).toEqual(but('plink'));
  await set({ minReactions: 50 });
  await expect.poll(visible).toEqual(['off']);
});

test('filters by minutes, hours and days, also ones you type', async () => {
  const ages = ['now', '12m', '45m', '1h', '2h', '23h', '1d', '6d', '1w'];
  html = feedPage(ages.map((age) => ({ id: age, name: 'N', text: 'x', age })));
  await start();
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 900 });
  await panel.goto(`chrome-extension://${new URL((await worker()).url()).host}/sidepanel.html`);
  await panel.getByRole('button', { name: 'Filters', exact: true }).click();
  const button = (name: string) => panel.getByRole('button', { name, exact: true });
  for (const [name, count] of [['30 minutes', 2], ['1 hour', 3], ['3 hours', 5], ['24 hours', 6], ['3 days', 7], ['1 week', 8], ['Any time', 9]] as const) {
    await button(name).click();
    await expect.poll(visible, name).toEqual(ages.slice(0, count));
  }
  await button('Custom').click();
  await expect.poll(visible).toEqual(ages.slice(0, 4)); // 2 hours to begin with
  await panel.getByLabel('Minutes, hours or days').selectOption('minutes');
  await panel.getByLabel('How many').fill('60');
  await panel.getByLabel('How many').press('Enter');
  await expect.poll(visible).toEqual(ages.slice(0, 3));
  await expect(button('Custom')).toHaveAttribute('aria-pressed', 'true'); // and not 1 hour
  await panel.getByLabel('How many').fill('0'); // not a time, so nothing changes
  await panel.getByLabel('How many').press('Enter');
  await panel.getByLabel('How many').fill('15');
  await panel.getByLabel('How many').press('Enter');
  await expect.poll(visible).toEqual(ages.slice(0, 2));
  await expect(panel.getByText('to Recent')).toBeVisible();
  await panel.screenshot({ path: 'test-results/panel-age.png', fullPage: true });
  await panel.reload();
  await panel.getByRole('button', { name: 'Filters', exact: true }).click();
  await expect(panel.getByLabel('How many')).toHaveValue('15');
  await panel.getByRole('button', { name: 'Reset' }).click();
  await expect(panel.getByLabel('How many')).toHaveCount(0);
  await expect.poll(visible).toEqual(ages);
});

const SEARCH = 'https://www.linkedin.com/search/results/content/?keywords=hiring';
const JOBS: FakePost[] = [
  { id: 'new', name: 'A', text: 'We are hiring a Go engineer', age: '8m' },
  { id: 'tips', name: 'B', text: 'Hiring managers read your resume for six seconds', age: '9m' },
  { id: 'tag', name: 'F', text: 'We are hiring a Rust engineer', age: 'with Asha Rao • 3h' },
  { id: 'old', name: 'C', text: 'We are hiring a Java engineer', age: '2h' },
  { id: 'rec', name: 'D', text: 'We are hiring', headline: 'IT Recruiter', age: '20m' },
];

test('filters a search for posts, without gaps, and starts over for the next one', async () => {
  html = searchPage(JOBS);
  await start({ onlyHiring: true, maxAgeMinutes: 60 });
  await page.goto(SEARCH);
  await expect.poll(visible).toEqual(['new', 'rec']);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => [...(window as any).seen])).toEqual(['pnew', 'prec']); // never drawn, not even for a moment
  const [a, b] = await Promise.all(['#pnew', '#prec'].map((id) => page.locator(id).boundingBox()));
  expect(b!.y - (a!.y + a!.height)).toBeCloseTo(8, 0);
  const total = async () => (await worker()).evaluate(async () => {
    const chrome = (globalThis as any).chrome;
    for (const tab of await chrome.tabs.query({})) { const r = await chrome.tabs.sendMessage(tab.id, 'linkedin-cockpit:count').catch(() => null); if (r) return [r.feed, r.shown, r.total]; }
  });
  expect(await total()).toEqual([true, 2, 5]);
  // LinkedIn puts in the next results without a new page.
  await page.evaluate(() => {
    history.pushState({}, '', '/search/results/content/?keywords=other');
    const cards = [...document.querySelectorAll('.card')];
    for (const card of cards.slice(1)) card.closest('[data-lazy-mount-id]')!.remove();
    cards[0]!.setAttribute('componentkey', 'update-card-focusotherFeedType_FLAGSHIP_SEARCH');
  });
  await expect.poll(total).toEqual([true, 1, 1]);
});

test('shows only jobs that fit you, and marks what a post leaves out', async () => {
  const oslo = '<a href="/jobs/view/2/"><p>Engineer</p><p>Acme</p><p>Oslo (On-site)</p></a>';
  html = searchPage([
    { id: 'fit', name: 'A', text: 'We are hiring! Experience: 1–3 Years<br>Location: Pune<br>Skills: Go' },
    { id: 'senior', name: 'B', text: 'We are hiring! Experience: 8+ Years' },
    { id: 'away', name: 'C', text: 'Join us', body: oslo },
    { id: 'silent', name: 'D', text: 'We are hiring! Location: Bangalore' },
    { id: 'chat', name: 'E', text: 'After 8 years of experience in Oslo I left' },
  ]);
  await start();
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 900 });
  await panel.goto(`chrome-extension://${new URL((await worker()).url()).host}/sidepanel.html`);
  await panel.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.goto(SEARCH);
  await panel.getByRole('switch', { name: 'Show only jobs that fit me' }).click();
  expect(await visible()).toHaveLength(5); // nothing filled in yet
  const type = async (label: string, text: string) => { await panel.getByLabel(label).fill(text); await panel.getByLabel(label).press('Enter'); };
  await type('Your years of experience', '2');
  await expect.poll(visible).toEqual(['fit', 'away', 'silent', 'chat']);
  await type('Places you want', 'Pune, Bengaluru');
  await expect.poll(visible).toEqual(['fit', 'silent', 'chat']);
  await type('Your skills', 'golang');
  const mark = (id: string) => page.locator(id).evaluate((el) => getComputedStyle(el, '::after').content);
  await expect.poll(() => mark('#psilent')).toBe('"Not stated: years, skills"');
  expect([await mark('#pfit'), await mark('#pchat')]).toEqual(['none', 'none']);
  await panel.screenshot({ path: 'test-results/panel-fit.png', fullPage: true });
  await type('Your years of experience', 'abc'); // not a number, so nothing changes
  await panel.getByLabel('Your years of experience').blur();
  await expect(panel.getByLabel('Your years of experience')).toHaveValue('2');
  await type('Your years of experience', '');
  await expect.poll(visible).toEqual(['fit', 'senior', 'silent', 'chat']);
  await panel.getByRole('button', { name: 'Reset' }).click();
  await expect.poll(visible).toHaveLength(5);
  await expect.poll(() => mark('#psilent')).toBe('none');
  await panel.getByRole('switch', { name: 'Show only jobs that fit me' }).click();
  await expect(panel.getByLabel('Places you want')).toHaveValue('Pune, Bengaluru');
});

test('keeps loading results while the last one is hidden, and stops at posts that are too old', async () => {
  const batch = (from: number, minutes: number, text: string) => [0, 1, 2].map((i): FakePost => ({ id: `s${from + i}`, name: 'N', text, age: minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h` }));
  const more = Array.from({ length: 30 }, (_, i) => batch(3 * (i + 1), (i + 1) * 5, i === 3 ? 'We are hiring' : 'A tip'));
  html = searchPage(batch(0, 1, 'A tip'), more);
  await start({ onlyHiring: true, maxAgeMinutes: 60 });
  await page.goto(`${SEARCH}&sortBy=%22date_posted%22`);
  const notice = page.locator('linkedin-cockpit-notice [role=status]');
  // Each round ends by itself, and you ask for the next.
  for (let i = 0; i < 4 && (await notice.getAttribute('data-kind')) !== 'done'; i++) {
    await expect(notice).toHaveAttribute('data-kind', /paused|done/, { timeout: 10_000 });
    if ((await notice.getAttribute('data-kind')) === 'paused') await notice.getByRole('button', { name: 'Check more posts' }).click();
    await page.waitForTimeout(500);
  }
  await expect(notice).toContainText('3 new posts fit your filters');
  await expect(notice).toContainText('The rest are older than you asked for. Try turning off Show only hiring posts.');
  expect(await visible()).toEqual(['s12', 's13', 's14']);
  const loads = await page.evaluate(() => (window as any).loads);
  expect(loads).toBeLessThan(17); // an hour is 12 batches
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => (window as any).loads)).toBe(loads);
  expect(await page.evaluate(() => { const main = document.querySelector('main')!; const last = document.querySelector('#ps14')!.getBoundingClientRect(); return main.scrollHeight - main.scrollTop - last.bottom; })).toBeLessThan(400); // no blank space below
  // Asking for older posts goes on from there.
  await set({ onlyHiring: true, maxAgeMinutes: 1440 });
  await expect.poll(() => page.evaluate(() => (window as any).loads)).toBeGreaterThan(loads);
  // Sorted by Top, a new post can still come.
  await start({ onlyHiring: true, maxAgeMinutes: 60 });
  await page.goto(SEARCH);
  await expect(notice).toHaveAttribute('data-kind', 'paused', { timeout: 10_000 });
  await expect(notice).not.toContainText('older than you asked for. ');
});

test('leaves Load more to you in a search, and leaves other searches alone', async () => {
  html = searchPage(JOBS, [[{ id: 'late', name: 'E', text: 'We are hiring', age: '30m' }]], true);
  await start({ onlyHiring: true });
  await page.goto(SEARCH);
  await expect.poll(visible).toEqual(['new', 'tag', 'old', 'rec']);
  await page.evaluate(() => { const main = document.querySelector('main')!; main.scrollTop = main.scrollHeight; });
  await page.waitForTimeout(1_500);
  expect(await page.evaluate(() => (window as any).loads)).toBe(0);
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect.poll(visible).toEqual(['new', 'tag', 'old', 'rec', 'late']);
  await page.goto('https://www.linkedin.com/search/results/people/?keywords=hiring');
  await expect.poll(visible).toHaveLength(5);
  await page.waitForTimeout(500);
  expect(await visible()).toEqual(['new', 'tips', 'tag', 'old', 'rec']);
});

test('the button opens a search in the LinkedIn tab, or in a new tab', async () => {
  html = searchPage(JOBS);
  await start({ maxAgeMinutes: 30 });
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 900 });
  await panel.goto(`chrome-extension://${new URL((await worker()).url()).host}/sidepanel.html`);
  // Here the panel is a tab of its own. In Chrome the tab in front is the page beside the panel.
  await panel.evaluate(() => { const { tabs } = (globalThis as any).chrome; const real = tabs.query.bind(tabs); tabs.query = async () => (await real({})).slice(1, 2); });
  await panel.getByLabel('Role').fill('go engineer');
  await panel.screenshot({ path: 'test-results/panel-find.png', fullPage: true });
  await panel.getByLabel('Role').press('Enter');
  await expect.poll(() => new URL(page.url()).searchParams.get('keywords')).toBe('go engineer');
  expect(new URL(page.url()).searchParams.get('contentType')).toBe('"jobs"');
  expect(new URL(page.url()).searchParams.get('datePosted')).toBe('"past-24h"');
  await expect.poll(visible).toEqual(['new', 'tips', 'rec']);
  await expect(panel.getByLabel('Role')).toHaveValue('go engineer');
  // Another site in front. A real new tab would leave the made-up LinkedIn.
  await panel.evaluate(() => { const w = globalThis as any; w.chrome.tabs.query = async () => [{ id: 999_999 }]; w.chrome.tabs.create = async ({ url }: { url: string }) => { w.opened = url; }; });
  await panel.getByRole('button', { name: 'Find openings' }).click();
  await expect.poll(() => panel.evaluate(() => (globalThis as any).opened)).toBe(page.url());
  await panel.reload();
  await expect(panel.getByLabel('Role')).toHaveValue('go engineer');
});

test('lists the openings, takes you to them, and ends', async () => {
  const pune = 'We are hiring!<br>Position: Backend Engineer<br>Company: Northwind<br>Location: Pune (Hybrid)<br>Experience: 1–3 Years<br>Salary: ₹14–18 LPA<br>Email: jobs@northwind.test';
  html = searchPage([
    { id: 'a', name: 'Mira', text: pune, age: '3h' },
    { id: 'tip', name: 'Lee', text: 'Five tips for your resume' },
    ...Array.from({ length: 4 }, (_, i): FakePost => ({ id: `f${i}`, name: 'Filler', text: 'A thought' })),
    { id: 'copy', name: 'Tom', text: `🚀 ${pune}`, age: '20m' },
    { id: 'b', name: 'Ann', text: 'Contoso is hiring!<br>Role: Platform Engineer<br>Apply here: https://jobs.contoso.test/1', age: '1d' },
    { id: 'thin', name: 'Jo', text: 'We are hiring! DM me' },
  ], [[{ id: 'late', name: 'Kim', text: 'Hiring: Data Analyst<br>Company: Fabrikam<br>Location: Remote', age: '2d' }]], true);
  await start();
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 900 });
  await panel.goto(`chrome-extension://${new URL((await worker()).url()).host}/sidepanel.html`);
  await panel.evaluate(() => { const w = globalThis as any; const real = w.chrome.tabs.query.bind(w.chrome.tabs); w.chrome.tabs.query = async () => (await real({})).slice(1, 2); w.chrome.tabs.create = async ({ url }: { url: string }) => { w.opened = url; }; });
  await page.goto(SEARCH);
  const rows = panel.locator('.opening');
  await expect(rows).toHaveCount(2);
  const first = rows.nth(0);
  await expect(first.getByRole('heading')).toHaveText('Backend Engineer');
  for (const text of ['Northwind', 'Pune (Hybrid)', '1–3 years', '₹14-18 LPA', 'jobs@northwind.test', 'By Tom · 20m ago · shared in 2 posts']) await expect(first).toContainText(text);
  await expect(rows.nth(1).locator('.unsaid')).toHaveCount(3);
  await expect(panel.locator('.end')).toContainText("2 openings left in 9 posts");
  await expect(panel.locator('.end')).toContainText("1 more post mentions hiring, but doesn't name the employer or the job.");
  await first.getByText('Words from the post').click();
  await expect(first.locator('blockquote').first()).toHaveText('Position: Backend Engineer');
  for (const colorScheme of ['light', 'dark'] as const) {
    await panel.emulateMedia({ colorScheme });
    await panel.screenshot({ path: `test-results/panel-openings-${colorScheme}.png`, fullPage: true });
  }
  await first.getByRole('button', { name: 'Go to post' }).click();
  await expect.poll(() => page.locator('#pcopy').evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBe(72);
  await rows.nth(1).getByRole('button', { name: 'Apply on jobs.contoso.test' }).click();
  expect(await panel.evaluate(() => (globalThis as any).opened)).toBe('https://jobs.contoso.test/1');
  // The end, which is kept while the page is open.
  await first.getByRole('button', { name: 'Done' }).click();
  await expect(rows).toHaveCount(1);
  await rows.getByRole('button', { name: 'Done' }).click();
  await expect(panel.locator('.end')).toContainText("You've finished this round");
  await expect(panel.locator('.end')).toContainText('9 posts read, 2 openings checked. You can stop here.');
  await panel.screenshot({ path: 'test-results/panel-done.png', fullPage: true });
  await page.waitForTimeout(1_200);
  expect(await page.evaluate(() => (window as any).loads)).toBe(0);
  await panel.getByRole('button', { name: 'Check more posts' }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.getByRole('heading')).toHaveText('Data Analyst');
  expect(await page.evaluate(() => (window as any).loads)).toBe(1);
  await panel.locator('.more summary').click();
  await panel.getByRole('button', { name: 'Put back' }).first().click();
  await expect(rows).toHaveCount(2);
  // The filters count here too.
  await set({ useFit: true, myYears: 9 });
  await expect(rows).toHaveCount(1);
});

test('in a search for jobs, lists what colleagues share, also with only recruiters on', async () => {
  const job = (company: string, more = '') => `<a href="/jobs/view/${company.length}/"><p>Backend Engineer</p><p>${company}</p><p>Pune (Hybrid)</p>${more}</a>`;
  html = searchPage([
    { id: 'in', name: 'Mira', headline: 'Java · Building systems @ Northwind', text: 'Come work with me', body: job('Northwind', '<p>4 connections work here</p>') },
    { id: 'out', name: 'Lee', headline: 'Coach', text: 'Great role', body: job('Contoso') },
  ]);
  await start({ recruiters: 'only' });
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 900 });
  await panel.goto(`chrome-extension://${new URL((await worker()).url()).host}/sidepanel.html`);
  await panel.evaluate(() => { const { tabs } = (globalThis as any).chrome; const real = tabs.query.bind(tabs); tabs.query = async () => (await real({})).slice(1, 2); });
  await page.goto(`${SEARCH}&contentType=%22jobs%22`);
  await expect.poll(visible).toEqual(['in', 'out']);
  const rows = panel.locator('.opening');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('.ask span')).toHaveText([/^Mira.*, who shared it, works there$/, '4 connections work there']);
  await expect(rows.nth(1).locator('.ask')).toHaveCount(0);
  await expect(panel.getByText("isn't used here")).toBeVisible();
  await panel.screenshot({ path: 'test-results/panel-ask.png', fullPage: true });
  // Everywhere else it still counts.
  await page.goto(SEARCH);
  await expect(panel.locator('.live')).toHaveText('0 of 2 posts shown');
});

test('a repost counts as from both people', async () => {
  html = feedPage([
    { id: 'page', name: 'Jobs Page', text: 'Great opportunity', page: true, body: repostBy('Talent Acquisition Specialist') },
    { id: 'eng', name: 'A', text: 'x', body: repostBy('Engineer') },
    { id: 'rec', name: 'B', text: 'x', headline: 'Recruiter', body: repostBy('Engineer') },
    { id: 'firm', name: 'C', text: 'x', body: repostBy('Recruiter, 900 followers', true) },
    { id: 'tool', name: 'D', text: 'x', headline: "Founder · A recruiter's judgement for every application" },
  ]);
  await start({ recruiters: 'only' });
  await expect.poll(visible).toEqual(['page', 'rec']);
  await set({ recruiters: 'hide' });
  await expect.poll(visible).toEqual(['eng', 'firm', 'tool']);
});

test('what is attached late counts the same as what is there from the start', async () => {
  const late = [DOCUMENT, PICTURE, VIDEO, JOB, repostBy('Recruiter')];
  const ids = late.map((_, i) => `l${i}`);
  const run = async (settings: object, wait: number) => {
    html = feedPage([...late.map((body, i): FakePost => ({ id: ids[i]!, name: 'N', text: 'x', body: wait ? `<div class="late" data-body="${i}"></div>` : body })), { id: 'plain', name: 'N', text: 'x' }]);
    await start(settings);
    await page.waitForTimeout(300 + wait);
    if (wait) await page.evaluate((all) => { for (const el of document.querySelectorAll<HTMLElement>('.late')) el.outerHTML = all[Number(el.dataset.body)]!; }, late);
    await page.waitForTimeout(400);
    return visible();
  };
  for (const settings of [{ types: { text: false } }, { types: { document: false, video: false } }, { types: { repost: false, job: false } }, { recruiters: 'only' }, { onlyHiring: true }]) {
    const atOnce = await run(settings, 0);
    expect(atOnce.length, JSON.stringify(settings)).toBeGreaterThan(0);
    for (const wait of [100, 1_200]) expect(await run(settings, wait), JSON.stringify(settings)).toEqual(atOnce);
  }
});

test('stops loading when nothing fits, says why, and goes on when asked', async () => {
  const batch = (b: number): FakePost[] => Array.from({ length: 5 }, (_, i) => ({ id: `b${b}-${i}`, name: 'N', text: 'x', reactions: '3' }));
  html = feedPage(batch(0), Array.from({ length: 60 }, (_, b) => batch(b + 1)));
  await start({ minReactions: 50 });
  const box = page.locator('linkedin-cockpit-notice [role=status]');
  await expect(box).toHaveAttribute('data-kind', 'paused', { timeout: 15_000 });
  await expect(box).toContainText('Try allowing fewer reactions.');
  // In the feed's column, clear of LinkedIn's tabs at the top.
  const at = (await box.boundingBox())!;
  expect(at.y).toBeGreaterThan(page.viewportSize()!.height / 2);
  const loads = () => page.evaluate(() => (window as any).loads);
  await page.waitForTimeout(500);
  const before = await loads();
  expect(before).toBeLessThan(20);
  await page.waitForTimeout(1_000);
  expect(await loads()).toBe(before);
  await box.getByRole('button', { name: 'Check more posts' }).click();
  await expect.poll(loads).toBeGreaterThan(before);
});

test('leaves no holes between posts that fit, also once it stops loading', async () => {
  const batch = (b: number): FakePost[] => Array.from({ length: 5 }, (_, i) => ({ id: `b${b}-${i}`, name: 'N', text: 'x', reactions: b % 3 === 2 && i === 2 ? '90' : '3' }));
  html = feedPage(batch(0), Array.from({ length: 60 }, (_, b) => batch(b + 1)));
  await start({ minReactions: 50 });
  // Scrolling on brings more posts, a few of which fit, also after the search has paused.
  const box = page.locator('linkedin-cockpit-notice [role=status]');
  let after = 0;
  for (let i = 0; i < 60 && after < 10; i++) {
    await page.evaluate(() => { const main = document.querySelector('main')!; main.scrollTop = main.scrollHeight; });
    await page.waitForTimeout(120);
    if ((await box.getAttribute('data-kind')) === 'paused') after++;
  }
  expect(after).toBe(10);
  await page.waitForTimeout(400);
  const loads = await page.evaluate(() => (window as any).loads);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as any).loads)).toBe(loads);
  const gaps = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.card')].filter((c) => c.checkVisibility({ visibilityProperty: true })).map((c) => c.getBoundingClientRect());
    return boxes.slice(1).map((b, i) => b.top - boxes[i]!.bottom);
  });
  expect(gaps.length).toBeGreaterThan(2);
  expect(Math.max(...gaps)).toBeLessThanOrEqual(8);
});

test('in a narrow window, presses Load more only when you ask, and once each time', async () => {
  const batch = (b: number): FakePost[] => Array.from({ length: 5 }, (_, i) => ({ id: `b${b}-${i}`, name: 'N', text: 'x', reactions: '3' }));
  html = feedPage(batch(0), Array.from({ length: 60 }, (_, b) => batch(b + 1)), true);
  const loads = () => page.evaluate(() => (window as any).loads);
  await start({ minReactions: 50 });
  const box = page.locator('linkedin-cockpit-notice [role=status]');
  await expect(box).toHaveAttribute('data-kind', 'empty', { timeout: 8_000 });
  await page.waitForTimeout(1_500);
  expect(await loads()).toBe(0);
  for (const n of [1, 2]) {
    await box.getByRole('button', { name: 'Check more posts' }).click();
    await expect.poll(loads).toBe(n);
    await page.waitForTimeout(1_200);
    expect(await loads()).toBe(n);
    await expect(box.getByRole('button', { name: 'Check more posts' })).toBeVisible({ timeout: 8_000 });
  }
});

test('in a narrow window, says why the feed is empty also with only a few posts', async () => {
  html = feedPage([{ id: 'one', name: 'N', text: 'x', reactions: '3' }, { id: 'two', name: 'N', text: 'y', reactions: '3' }], [[{ id: 'three', name: 'N', text: 'z', reactions: '90' }]], true);
  await start({ minReactions: 50 });
  const box = page.locator('linkedin-cockpit-notice [role=status]');
  await expect(box).toContainText('None of 2 posts fit your filters', { timeout: 6_000 });
  await box.getByRole('button', { name: 'Check more posts' }).click();
  await expect.poll(visible).toEqual(['three']);
  await expect(box).toBeHidden();
});

test('nothing changes under you while you scroll', async () => {
  const some = (b: number): FakePost[] => Array.from({ length: 5 }, (_, i) => ({ id: `s${b}-${i}`, name: 'N', text: 'x', headline: (b + i) % 3 ? 'Engineer' : 'Technical Recruiter', reactions: String(20 + ((b * 7 + i * 13) % 60)) }));
  const fits = Array.from({ length: 16 }, (_, b) => some(b)).flat().filter((p) => p.headline !== 'Engineer' && Number(p.reactions) >= 50).map((p) => p.id);
  expect(fits.length).toBeGreaterThan(5);
  const run = async () => {
    html = feedPage(some(0), Array.from({ length: 15 }, (_, b) => some(b + 1)));
    await start({ recruiters: 'only', minReactions: 50 });
    await page.evaluate(() => {
      const w = window as any;
      // Likes keep changing on every post, as they do on LinkedIn, and LinkedIn draws posts again.
      w.tick = setInterval(() => {
        for (const span of document.querySelectorAll('[aria-label^=Reaction] span')) span.textContent = span.textContent === '1' ? '900' : '1';
      }, 50);
    });
    for (let i = 0; i < 40; i++) {
      await page.evaluate((up) => { const main = document.querySelector('main')!; main.dispatchEvent(new WheelEvent('wheel', { bubbles: true })); main.scrollBy(0, up ? -500 : 700); }, i % 4 === 3);
      await page.waitForTimeout(40);
    }
    await page.evaluate(() => {
      const main = document.querySelector('main')!;
      for (const row of document.querySelectorAll('[data-lazy-mount-id^=ms]')) row.innerHTML = row.innerHTML.replace(/ data-linkedin-cockpit-hidden="\w+"/g, '');
      main.scrollTop = 0;
    });
    await page.waitForTimeout(200);
    const seen = await page.evaluate(() => [...(window as any).seen].map((id: string) => id.slice(1)));
    return { shown: await visible(), seen };
  };
  const first = await run();
  expect(first.shown).toEqual(fits);
  expect([...first.seen].sort()).toEqual([...fits].sort()); // no other post was ever drawn, not for one frame
  const second = await run();
  expect(second.shown).toEqual(first.shown);
});

test('says so when LinkedIn stops sending posts, and goes on when it is back', async () => {
  const batch = (b: number): FakePost[] => Array.from({ length: 5 }, (_, i) => ({ id: `b${b}-${i}`, name: 'N', text: 'x' }));
  html = feedPage(batch(0), [batch(1), batch(2)], true);
  await start();
  const box = page.locator('linkedin-cockpit-notice [role=status]');
  await page.evaluate(() => { (window as any).silent = true; const main = document.querySelector('main')!; main.scrollTop = main.scrollHeight; });
  const more = async () => (await worker()).evaluate(async () => {
    const { tabs } = (globalThis as any).chrome;
    for (const tab of await tabs.query({})) await tabs.sendMessage(tab.id, { cockpit: 'more' }).catch(() => null);
  });
  await page.waitForTimeout(300);
  await more();
  await expect(box).toHaveAttribute('data-kind', 'stuck', { timeout: 14_000 });
  await expect(box.getByRole('button', { name: 'Refresh feed' })).toBeVisible();
  await page.evaluate(() => { (window as any).silent = false; });
  await more();
  await expect.poll(() => page.evaluate(() => (window as any).loads)).toBeGreaterThan(0);
  await expect(box).toBeHidden();
});

test('filters the Network tab too', async () => {
  html = feedPage([{ id: 'a', name: 'A', text: 'x' }, { id: 'ad', name: 'Brand', text: 'Buy', page: true, promoted: 'Promoted' }]).replace(/data-testid="mainFeed"/, 'data-testid="NetworkFeedListCollection"');
  await start();
  await expect(page.locator('[data-linkedin-cockpit-hidden]')).toHaveCount(1);
});

test('starts over when you switch between For you and Network', async () => {
  html = feedPage(Array.from({ length: 80 }, (_, i) => ({ id: `p${i}`, name: 'N', text: 'x', reactions: '3' })));
  await start();
  await set({ minReactions: 50 });
  const box = page.locator('linkedin-cockpit-notice [role=status]');
  await expect(box).toHaveAttribute('data-kind', 'paused');
  // LinkedIn swaps the list without loading a new page.
  await page.evaluate(() => {
    const old = document.querySelector('[data-testid=mainFeed]')!;
    const cards = [...old.querySelectorAll('[componentkey^=update-card-focus]')].slice(0, 3).map((c, i) => {
      const copy = c.cloneNode(true) as HTMLElement;
      copy.setAttribute('componentkey', `update-card-focusnet${i}`);
      copy.removeAttribute('data-linkedin-cockpit-hidden');
      return copy;
    });
    const list = document.createElement('div');
    list.dataset.testid = 'NetworkFeedListCollection';
    list.append(...cards);
    old.replaceWith(list);
  });
  await expect(page.locator('[data-linkedin-cockpit-hidden=gone]')).toHaveCount(3);
  await expect(box).toBeHidden();
  await expect(page.locator('html[data-linkedin-cockpit-paused]')).toHaveCount(0);
});

test('many hidden posts in a row leave no gap', async () => {
  html = feedPage([...Array.from({ length: 30 }, (_, i): FakePost => ({ id: `r${i}`, name: 'R', text: 'x', headline: 'Recruiter' })), { id: 'last', name: 'Eng', text: 'x' }]);
  const top = () => page.locator('#plast').evaluate((el) => el.getBoundingClientRect().top - document.querySelector('[data-lazy-mount-id="s"]')!.getBoundingClientRect().bottom);
  await start({ recruiters: 'hide' });
  await expect.poll(visible).toEqual(['last']);
  expect(await top()).toBeLessThanOrEqual(8);
  await set({});
  await expect.poll(visible).toHaveLength(31);
});

test('says why the feed is empty, and opens the panel from there', async () => {
  html = feedPage(Array.from({ length: 20 }, (_, i): FakePost => ({ id: `t${i}`, name: 'N', text: 'x' })));
  await start({ types: { text: false } });
  const box = page.locator('linkedin-cockpit-notice [role=status]');
  await expect(box).toContainText('20 checked, 0 found');
  await expect(box).toContainText('None of 20 posts fit your filters', { timeout: 8_000 }); // once no more come
  await expect(box).toContainText('Try turning on more post types.');
  await (await worker()).evaluate(() => { const c = (globalThis as any).chrome; const open = c.sidePanel.open.bind(c.sidePanel); (globalThis as any).opened = 'no'; c.sidePanel.open = (o: object) => open(o).then(() => { (globalThis as any).opened = 'yes'; }, (e: Error) => { (globalThis as any).opened = e.message; }); });
  await box.getByRole('button', { name: 'Edit filters' }).click();
  await expect.poll(async () => (await worker()).evaluate(() => (globalThis as any).opened)).toBe('yes');
});

test('leaves other pages alone', async () => {
  await start();
  await page.goto('https://www.linkedin.com/feed/update/urn:li:activity:1/');
  await page.waitForTimeout(400);
  expect(await visible()).toHaveLength(POSTS.length);
});

test('the panel changes the feed', async () => {
  await start();
  const id = new URL((await worker()).url()).host;
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 900 });
  const errors: string[] = [];
  panel.on('pageerror', (e) => errors.push(e.message));
  await panel.goto(`chrome-extension://${id}/sidepanel.html`);
  await panel.getByRole('button', { name: 'Filters', exact: true }).click();
  await panel.getByRole('button', { name: 'Only recruiters' }).click();
  await expect.poll(visible).toEqual(['rec', 'me']);
  await panel.getByRole('button', { name: 'Hide recruiters' }).click();
  await expect(panel.getByRole('button', { name: 'Only recruiters' })).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(visible).toEqual(without('rec'));
  await panel.getByRole('button', { name: '500+' }).click();
  await expect.poll(visible).toEqual(['eng', 'me']);
  await panel.getByRole('group', { name: 'Reactions' }).getByRole('button', { name: 'Any' }).click();
  await panel.getByText('More filters').click();
  await panel.getByRole('button', { name: 'Videos' }).click();
  await panel.getByRole('switch', { name: 'Filter by headline' }).check();
  await panel.getByLabel('Hide if it has').fill('ceo, poet');
  await panel.getByLabel('Hide if it has').press('Enter');
  await expect(panel.locator('summary')).toContainText('2 on');
  for (const colorScheme of ['light', 'dark'] as const) {
    await panel.emulateMedia({ colorScheme });
    await panel.screenshot({ path: `test-results/panel-${colorScheme}.png`, fullPage: true });
  }
  await page.bringToFront();
  await expect.poll(visible).toEqual(without('rec', 'vid'));
  await panel.reload();
  await panel.getByRole('button', { name: 'Filters', exact: true }).click();
  await panel.getByText('More filters').click();
  await expect(panel.getByLabel('Hide if it has')).toHaveValue('ceo, poet');
  await panel.getByRole('button', { name: 'Select all' }).click();
  await expect(panel.getByRole('button', { name: 'Videos' })).toHaveAttribute('aria-pressed', 'true');
  await panel.getByRole('button', { name: 'Reset' }).click();
  await expect(panel.getByRole('button', { name: 'Everyone' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByRole('button', { name: 'Reset' })).toHaveCount(0);
  await panel.getByRole('switch', { name: 'Filter by headline' }).check();
  await expect(panel.getByLabel('Hide if it has')).toHaveValue('ceo, poet'); // your words survive a reset
  expect(errors).toEqual([]);
});
