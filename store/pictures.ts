/** Draws the pictures for the Chrome Web Store: the real extension on a made-up feed. */
import { chromium, expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { feedPage, LINK, repostBy, type FakePost } from '../tests/fixtures';

const POSTS: FakePost[] = [
  { id: 'a', name: 'Mira Kos', headline: 'Engineering Lead at Northwind', text: "We're hiring a Backend Engineer. You will own our event pipeline, in Go and Postgres. Remote in Europe.", reactions: '42', age: '3h' },
  { id: 'b', name: 'Brightly', page: true, promoted: 'Promoted', text: 'Grow your pipeline 10x with one simple trick.', reactions: '3', body: LINK },
  { id: 'c', name: 'Tom Hale', headline: 'Technical Recruiter at Contoso', text: 'New opening in Lisbon: Platform Engineer, 4+ years of experience. Send me your resume.', reactions: '18', age: '6h' },
  { id: 'd', name: 'Lee Park', headline: 'Speaker and coach', why: 'likes this', text: 'I woke up at 4 am for 30 days. Here is what it taught me about sales.', reactions: '1,204', age: '2d' },
  { id: 'e', name: 'Priya Nair', headline: 'Founder at Fabrikam', text: 'Fabrikam is hiring its first designer to join our team of six. Details below.', reactions: '27', age: '9h', body: '<a href="/jobs/view/1/"><p>Product Designer</p><p>Fabrikam</p><p>Lisbon (Hybrid)</p><p>3 connections work here</p></a>' },
  { id: 'f', name: 'Jo Lind', headline: 'Staff Engineer', text: 'How we cut our build time from 20 minutes to 3, step by step.', reactions: '310', age: '1d' },
  { id: 'g', name: 'City Jobs', page: true, text: 'Great opportunity', body: repostBy('Talent Acquisition Specialist'), reactions: '8', age: '5h' },
];
const LOOK = `body{background:#f4f2ee;font:15px/21px system-ui}main{height:100vh;overflow:hidden!important;padding:20px 24px}aside,h2,[data-lazy-mount-id=s],img,svg,.bar button:nth-child(n+2),.bar>button,#end{display:none!important}
[data-testid=mainFeed]{gap:10px!important;max-width:620px;margin:auto}.card{min-height:0!important;padding:14px 18px;border:1px solid #e0dfdc!important;border-radius:10px;background:#fff}.card p{margin:0;color:#666;font-size:13px}.card a{color:inherit;text-decoration:none}
.card a>div>p:first-child{color:#111;font-size:16px;font-weight:600}.card p:has([data-testid=expandable-text-box]){margin:10px 0 4px;color:#111;font-size:15px}.card button{border:0;background:none;color:#666;font:inherit}[data-testid=expandable-text-button]{display:none}.bar{margin-top:8px;color:#666;font-size:13px}.bar button{padding:0}.bar button::after{content:' reactions'}
.card>a[href^="/jobs"],.card>a[href*="example.com"]{display:block;margin-top:8px;padding:10px 12px;border:1px solid #e0dfdc;border-radius:8px}figure{margin:0}`;

const SHOTS: [string, string, object][] = [
  ['1-openings', 'A short list of openings, not an endless feed', { onlyHiring: true }],
  ['2-hiring', 'Show only the posts that offer a job', { onlyHiring: true }],
  ['3-words', 'Look for the words that matter to you', { useWords: true, wordsOnly: 'engineer, go', maxAgeMinutes: 1440 }],
  ['4-fit', 'Show the jobs that fit you', { onlyHiring: true, useFit: true, myYears: 5, myPlaces: 'Lisbon', myRemote: true, mySkills: 'go, kubernetes' }],
];
test('pictures', async () => {
  const extension = resolve('.output/chrome-mv3');
  const context = await chromium.launchPersistentContext('', { channel: 'chromium', args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] });
  await context.route('https://**/*', (route) => (route.request().url().startsWith('https://www.linkedin.com/feed') ? route.fulfill({ contentType: 'text/html', body: feedPage(POSTS).replace('</style>', `${LOOK}</style>`) }) : route.abort()));
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const feed = await context.newPage();
  await feed.setViewportSize({ width: 840, height: 680 });
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 680 });
  const sheet = await context.newPage();
  await sheet.setViewportSize({ width: 1280, height: 800 });
  for (const [name, title, settings] of SHOTS) {
    await worker.evaluate((s) => (globalThis as any).chrome.storage.local.set({ agreed: 2, settings: s }), settings);
    await feed.goto('https://www.linkedin.com/feed/');
    await expect(feed.locator('[data-linkedin-cockpit-hidden]').first()).toBeAttached();
    const shown = await feed.locator('.card:visible').count();
    await panel.goto(`chrome-extension://${new URL(worker.url()).host}/sidepanel.html`);
    // The panel is in a tab of its own here, so it is told which tab has the feed.
    await panel.evaluate(() => { const { tabs } = (globalThis as any).chrome; const real = tabs.query.bind(tabs); tabs.query = async () => (await real({})).slice(1, 2); });
    if (name !== '1-openings') await panel.getByRole('button', { name: 'Filters', exact: true }).click();
    await expect(panel.locator('.live')).toHaveText(`${shown} of ${POSTS.length} posts shown`);
    if (name === '4-fit') await panel.getByText('Show only jobs that fit me').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    if (name === '3-words') await panel.getByText('Filter by words').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const [left, right] = [await feed.screenshot(), await panel.screenshot()].map((b) => `data:image/png;base64,${b.toString('base64')}`);
    await sheet.setContent(`<body style="margin:0;width:1280px;height:800px;background:#0a66c2;font:600 34px system-ui;color:#fff;text-align:center"><div style="padding:24px 0 20px;line-height:40px">${title}</div><div style="display:flex;width:1220px;margin:auto;border-radius:12px;overflow:hidden"><img src="${left}"><img src="${right}"></div></body>`);
    await sheet.screenshot({ path: `store/pictures/${name}.png` });
  }
  await sheet.setViewportSize({ width: 440, height: 280 });
  const icon = (await import('node:fs')).readFileSync('public/icon/128.png').toString('base64');
  await sheet.setContent(`<body style="margin:0;height:280px;display:grid;place-content:center;justify-items:center;gap:18px;background:#f4f2ee;font:600 25px system-ui;color:#111"><img width="96" src="data:image/png;base64,${icon}">See the posts you came for</body>`);
  await sheet.screenshot({ path: 'store/pictures/small-tile.png' });
  await context.close();
});
