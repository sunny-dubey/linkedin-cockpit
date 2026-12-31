import { describe, expect, test, vi } from 'vitest';
vi.mock('wxt/browser', () => ({ browser: {} }));
import { isFeedPath, isFilteredPath, readAge, readCount } from '../../lib/linkedin-adapter';
import { createPacer, roomFor } from '../../lib/pacer';
import { searchUrl } from '../../lib/search';
import { DEFAULTS, hasAny, isHiring, isRecruiter, notStated, resetFilters, shouldShow, suggestChange, toSettings, TYPE_KEYS, type PostFacts, type Settings } from '../../lib/settings';

const post = (p: Partial<PostFacts> = {}): PostFacts => ({
  isAd: false, isSuggestion: false, isActivity: false, headline: 'Software Engineer', text: 'Hello', types: ['text'], reactions: 10, ageMinutes: 300, ...p,
});
const shows = (p: Partial<PostFacts>, s: Partial<Settings>) => shouldShow(post(p), { ...DEFAULTS, ...s });

describe('recruiters', () => {
  test.each(['Technical Recruiter @ Acme', 'Lead Recruiter | Ex-Google', 'Talent Acquisition Specialist', 'Senior HR Manager', 'TA Partner at Acme', 'IT Recruitment', 'Headhunter', 'Talent at Acme', 'People | Talent @ Acme', 'Head of Talent', 'Product Hiring for Fullstack, Python', 'Building teams | Recruiters network', 'Human Resources', 'Recruiter for startups'])('%s', (h) => expect(isRecruiter(h)).toBe(true));
  test.each(['Software Engineer', 'Working 24 hr shifts', 'CTO at Threads', 'Chris | Data', 'Metadata lead', 'Engineering Manager', 'I hire engineers', 'Hiring Engineers! Head of Engineering at Acme', 'We are hiring', 'Talent for design', 'Building talent tools at Acme', "Founder, Flow · A recruiter's judgement for every application", 'A recruiter’s best friend', 'AI for recruiters', 'Helping recruiters hire faster'])('not %s', (h) => expect(isRecruiter(h)).toBe(false));
});

describe('hiring posts', () => {
  test.each([
    "We're hiring a Backend Engineer", 'We’re hiring!', '𝗪𝗲 𝗮𝗿𝗲 𝗵𝗶𝗿𝗶𝗻𝗴', 'Mindtickle IS HIRING! If you are dreaming', '🚀 Testsigma is Hiring | Backend Engineer | Bengaluru', "🚀 Moody's Corporation Hiring | Software Engineer",
    "I'm hiring for two founding engineer roles", 'Hiring: SDE 2 at Acme', '🔥 URGENT HIRING Job Title: Java Engineer', 'Hiring for our Pune office', 'Come build with us #hiring', 'IIT Guys with 3-6 YOE, I have an open role for you', 'DM me your resume', 'Please share your updated CV',
    'Interested candidates can write to me', 'We are looking for a designer to join our team', 'Company: Acme 📍 Location: Remote US 💼 Experience: 3+ years', 'Send your resume to jobs@acme.com', 'Hiring Product Engineer, Backend Bangalore | Full Time',
  ])('%s', (text) => expect(isHiring(post({ text }))).toBe(true));
  test.each([
    "I'm looking for a job as a backend developer", 'I am actively looking for new opportunities. DM me, happy to share my resume', '#OpenToWork Please share your leads', "I'm happy to announce that, as a hiring manager in 2026, I don't care about degrees",
    'The hiring process is broken', 'Nobody is hiring juniors', 'Hiring managers read your resume for six seconds', 'Hiring your first engineer is hard', 'We are not hiring right now', 'Why companies stopped hiring', 'Hiring freeze at Acme', 'Your resume needs one page', 'I got hired at Google!', 'Queues explained', '', 'Hiring for attitude beats hiring for skill',
  ])('not %s', (text) => expect(isHiring(post({ text }))).toBe(false));
  test('an attached job is enough, and a recruiter needs to say less', () => {
    expect(isHiring(post({ hasJob: true, types: ['repost'] }))).toBe(true);
    expect(isHiring(post({ text: 'New opening in Pune', headline: 'Technical Recruiter' }))).toBe(true);
    expect(isHiring(post({ text: 'Five resume tips', headline: 'Technical Recruiter' }))).toBe(false);
  });
  test('works with the other filters', () => {
    expect(shows({ text: "We're hiring" }, { onlyHiring: true })).toBe(true);
    expect(shows({ text: 'Hello' }, { onlyHiring: true })).toBe(false);
    expect(shows({ text: "We're hiring", headline: 'Recruiter' }, { onlyHiring: true, recruiters: 'hide' })).toBe(false);
    expect(suggestChange([post(), post()], { ...DEFAULTS, onlyHiring: true })).toMatch(/only hiring/);
  });
});

describe('words', () => {
  test('whole words, in any case, also plural', () => {
    expect(hasAny('Two Coaches and a COACH', 'coach')).toBe(true);
    expect(hasAny('Cockroach', 'roach')).toBe(false);
    expect(hasAny('Google', 'go')).toBe(false);
    expect(hasAny('Growth marketing', 'market')).toBe(false);
    expect(hasAny('Growth marketing', 'market*')).toBe(true);
    expect(hasAny('#OpenToWork now', '#opentowork')).toBe(true);
    expect(hasAny('C++ (senior)', 'c++')).toBe(true);
    expect(hasAny('anything', ' , *')).toBe(false);
  });
});

describe('shouldShow', () => {
  test('by default hides nothing, and ads and suggestions when asked', () => {
    expect(shows({}, {})).toBe(true);
    expect(shows({ isActivity: true, headline: undefined, reactions: undefined }, {})).toBe(true);
    expect(shows({ isAd: true }, {})).toBe(true);
    expect(shows({ isAd: true }, { hideAds: true })).toBe(false);
    expect(shows({ isSuggestion: true }, {})).toBe(true);
    expect(shows({ isSuggestion: true }, { hideAds: true })).toBe(false);
  });
  test('headline', () => {
    expect(shows({ headline: 'Technical Recruiter' }, { recruiters: 'hide' })).toBe(false);
    expect(shows({ headline: undefined }, { recruiters: 'hide' })).toBe(true);
    expect(shows({}, { useHeadline: true, headlineOnly: 'engineer' })).toBe(true);
    expect(shows({ headline: 'Poet' }, { useHeadline: true, headlineOnly: 'engineer' })).toBe(false);
    expect(shows({ headline: 'Poet' }, { useHeadline: false, headlineOnly: 'engineer' })).toBe(true);
  });
  test('only recruiters', () => {
    const s = { recruiters: 'only' } as const;
    expect(shows({ headline: 'Technical Recruiter' }, s)).toBe(true);
    expect(shows({ headline: 'Software Engineer' }, s)).toBe(false);
    expect(shows({ headline: undefined }, s)).toBe(false);
    expect(shows({ headline: 'Recruiter', reactions: 3 }, { ...s, minReactions: 10 })).toBe(false);
    expect(suggestChange([post(), post()], { ...DEFAULTS, ...s })).toMatch(/only recruiters/);
  });
  test('types mix: any one that is on is enough', () => {
    const types = { ...DEFAULTS.types, image: false };
    expect(shows({ types: ['image'] }, { types })).toBe(false);
    expect(shows({ types: ['image', 'link'] }, { types })).toBe(true);
  });
  test('numbers: what could not be read is not held against a post', () => {
    expect(shows({ reactions: 10 }, { minReactions: 11 })).toBe(false);
    expect(shows({ reactions: undefined }, { minReactions: 11 })).toBe(true);
    expect(shows({ ageMinutes: 10_080 }, { maxAgeMinutes: 1440 })).toBe(false);
  });
  test('a repost counts as from both people', () => {
    const repost = { types: ['repost'] as const, headline: undefined, originalHeadline: 'Talent Acquisition Specialist' };
    const p = { ...repost, types: ['repost' as const] };
    expect(shows(p, { recruiters: 'only' })).toBe(true);
    expect(shows(p, { recruiters: 'hide' })).toBe(false);
    expect(shows({ ...p, headline: 'Engineer' }, { recruiters: 'hide' })).toBe(false);
    expect(shows(p, { useHeadline: true, headlineOnly: 'talent' })).toBe(true);
    expect(shows(p, { useHeadline: true, headlineHide: 'talent' })).toBe(false);
    expect(isHiring(post({ ...p, text: 'New opening in Pune' }))).toBe(true);
  });
});

test('stops loading well before the page runs out of memory', () => {
  expect(roomFor(703e6)).toBe(55); // ran out at 77
  expect(roomFor(100e6)).toBe(30);
  expect(roomFor(4.3e9)).toBeGreaterThan(400);
});

test('the tip names the filter that hides the most', () => {
  const s = { ...DEFAULTS, recruiters: 'hide' as const, minReactions: 100 };
  expect(suggestChange([post(), post(), post({ headline: 'Recruiter', reactions: 500 })], s)).toMatch(/reactions/);
});
describe('finding hiring posts', () => {
  const asked = (role: string, maxAgeMinutes: number | null = null) => new URL(searchUrl({ role, maxAgeMinutes }));
  test('searches for posts with a job attached for the role, newest first', () => {
    const url = asked('  backend   engineer ');
    expect(url.origin + url.pathname).toBe('https://www.linkedin.com/search/results/content/');
    expect(Object.fromEntries(url.searchParams)).toEqual({ keywords: 'backend engineer', contentType: '"jobs"', sortBy: '"date_posted"' });
    expect(isFilteredPath(url.pathname)).toBe(true);
    expect(asked('').searchParams.get('keywords')).toBe('hiring');
  });
  test('what you type stays part of the words', () => {
    const url = asked('C# & C++ "lead"?x=1#y');
    expect(url.searchParams.get('keywords')).toBe('C# & C++ "lead"?x=1#y');
    expect([url.hash, [...url.searchParams.keys()]]).toEqual(['', ['keywords', 'contentType', 'sortBy']]);
  });
  test('asks for the shortest time that has all you want', () => {
    expect([null, 15, 1440, 1441, 10_080, 20_000, 43_200, 50_000].map((age) => asked('x', age).searchParams.get('datePosted')))
      .toEqual([null, '"past-24h"', '"past-24h"', '"past-week"', '"past-week"', '"past-month"', '"past-month"', null]);
  });
  test('only searches for posts are filtered', () => {
    expect(['/feed/', '/search/results/content/', '/search/results/content'].map(isFilteredPath)).toEqual([true, true, true]);
    expect(['/search/results/people/', '/search/results/all/', '/jobs/search-results/', '/search/results/content/x', '/in/asha/'].map(isFilteredPath)).toEqual([false, false, false, false, false]);
  });
  test('the role filters nothing and survives a reset', () => {
    expect(shows({}, { role: 'designer' })).toBe(true);
    expect(resetFilters({ ...DEFAULTS, role: 'designer', onlyHiring: true })).toEqual({ ...DEFAULTS, role: 'designer' });
  });
});

describe('jobs that fit you', () => {
  const me = { useFit: true, myYears: 2, myPlaces: 'Pune', mySkills: 'go' };
  const job = (text: string) => ({ text: `We're hiring! ${text}` });
  test('hides jobs that ask for something else, and keeps what is not stated', () => {
    expect(shows(job('Experience: 1-3 years. Location: Pune. Skills: Go'), me)).toBe(true);
    expect(shows(job('Experience: 5+ years'), me)).toBe(false);
    expect(shows(job('Location: Oslo'), me)).toBe(false);
    expect(shows(job('Skills: Java'), me)).toBe(false);
    expect(shows(job(''), me)).toBe(true);
    expect(notStated(post(job('Location: Pune')), { ...DEFAULTS, ...me })).toEqual(['years', 'skills']);
  });
  test('leaves other posts alone, and does nothing when off', () => {
    expect(shows({ text: 'After 8 years in Oslo I now write Java' }, me)).toBe(true);
    expect(notStated(post({ text: 'Hello' }), { ...DEFAULTS, ...me })).toEqual([]);
    expect(shows(job('Experience: 5+ years'), { ...me, useFit: false })).toBe(true);
    expect(notStated(post(job('')), { ...DEFAULTS, ...me, useFit: false })).toEqual([]);
  });
  test('reads an attached job too', () => {
    expect(shows({ text: 'Join us', hasJob: true, attached: 'Backend Engineer | Acme | Oslo (On-site)' }, me)).toBe(false);
    expect(shows({ text: 'Join us', hasJob: true, attached: 'Backend Engineer | Acme | India (Remote)' }, { ...me, myRemote: true })).toBe(true);
    expect(notStated(post({ text: 'Join us', hasJob: true, attached: 'Engineer | Acme | Pune (Hybrid)' }), { ...DEFAULTS, ...me })).toEqual(['years', 'skills']);
  });
  test('says which part is in the way, and a reset keeps your details', () => {
    const settings = { ...DEFAULTS, ...me };
    expect(suggestChange([post(job('Experience: 9 years'))], settings)).toBe('Try other years of experience.');
    expect(suggestChange([post(job('Location: Oslo'))], settings)).toBe('Try more places, or allow remote jobs.');
    expect(resetFilters(settings)).toEqual({ ...DEFAULTS, myYears: 2, myPlaces: 'Pune', mySkills: 'go' });
  });
});

describe('date posted', () => {
  test('a post that tags others has its age behind their names', () => {
    expect(['with Asha Rao • 46m •', 'with Asha Rao and 3 others • 2d • Edited •', 'with 5 years of Go', 'with Go • 5 years', 'Engineer • 5y • Java'].map(readAge)).toEqual([46, 2880, undefined, undefined, undefined]);
  });
  const passes = (limit: number, ...labels: string[]) => labels.map((label) => shows({ ageMinutes: readAge(label) }, { maxAgeMinutes: limit }));
  test('minutes and hours, as LinkedIn rounds them down', () => {
    expect(passes(30, '29m •', '30m •', '1h •', 'now •', '40s •')).toEqual([true, false, false, true, true]);
    expect(passes(60, '59m •', '1h •')).toEqual([true, false]);
    expect(passes(180, '2h •', '3h •')).toEqual([true, false]);
    expect(passes(1440, '23h •', '1d •', '2d •')).toEqual([true, false, false]); // "1d" is up to 48 hours old
    expect(passes(10_080, '6d •', '1w •')).toEqual([true, false]);
  });
  test('every number of minutes works, with no rounding of its own', () => {
    for (let n = 1; n < 60; n++) expect(passes(n, `${n - 1}m •`, `${n}m •`)).toEqual([true, false]);
  });
});

describe('settings saved by an older version', () => {
  test('keep what still exists', () => {
    expect(toSettings({ hideRecruiters: true })).toEqual({ ...DEFAULTS, recruiters: 'hide' });
    expect(toSettings({ onlyRecruiters: true, onlyHiring: true })).toEqual({ ...DEFAULTS, recruiters: 'only', onlyHiring: true });
    expect(toSettings({ useReactions: true, minReactions: 75, maxReactions: 900 })).toEqual({ ...DEFAULTS, minReactions: 75 });
    expect(toSettings({ maxAgeHours: 24 })).toEqual({ ...DEFAULTS, maxAgeMinutes: 1440 });
    expect(toSettings({ maxAgeHours: 24, maxAgeMinutes: null }).maxAgeMinutes).toBeNull();
    expect(toSettings({ useReactions: false, minReactions: 75 }).minReactions).toBeNull();
    expect(toSettings({ who: { third: false }, useComments: true, minComments: 5, hideSuggestions: false })).toEqual(DEFAULTS);
    expect(toSettings({ types: { text: false, poll: false } }).types).toEqual({ ...DEFAULTS.types, text: false });
  });
  test('a mix that left only types which are gone does not hide everything', () => {
    const none = Object.fromEntries(TYPE_KEYS.map((k) => [k, false]));
    expect(toSettings({ types: { ...none, poll: true } }).types).toEqual(DEFAULTS.types);
  });
  test('saving and loading changes nothing', () => {
    const s: Settings = { ...DEFAULTS, recruiters: 'only', minReactions: 50, maxAgeMinutes: 90, useWords: true, wordsOnly: 'go', types: { ...DEFAULTS.types, video: false } };
    expect(toSettings(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(resetFilters(s)).toEqual({ ...DEFAULTS, wordsOnly: 'go' });
  });
});
test('reading', () => {
  expect(['1,247', '1.247', '1.2K', '\u200b', '57', '3M'].map(readCount)).toEqual([1247, 1247, 1200, 0, 57, 3e6]);
  expect(['5h •', '1w •', '2mo • Edited •', '30m •', '10,165 followers', '5 hidden tips'].map(readAge)).toEqual([300, 10_080, 87_600, 30, undefined, undefined]);
  expect(['/feed/', '/feed', '/feed/foryou/', '/feed/update/urn:li:activity:1/', '/in/me/', '/feed/hashtag/x/'].map(isFeedPath)).toEqual([true, true, true, false, false, false]);
});
test('the pacer stops a search nobody is watching', () => {
  const pacer = createPacer(2);
  expect(['a', 'b', 'a'].map((id) => pacer.place(id))).toEqual(['gone', 'gone', 'gone']);
  pacer.active();
  expect(['c', 'd', 'e'].map((id) => pacer.place(id))).toEqual(['gone', 'gone', 'space']);
  expect(pacer.paused()).toBe(true);
  pacer.reset();
  expect(pacer.place('e')).toBe('gone');
});

describe('deterministic', () => {
  // The same made-up posts and settings on every run.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const posts = Array.from({ length: 300 }, () => post({
    isAd: random() < 0.1, isSuggestion: random() < 0.05, isActivity: random() < 0.4, headline: pick([undefined, 'Recruiter', 'Engineer', 'HR Lead', 'CEO']),
    originalHeadline: pick([undefined, undefined, 'Recruiter', 'Engineer']),
    text: pick(['', 'We are hiring', 'Python tips']), types: [pick(TYPE_KEYS)], reactions: pick([undefined, 0, 9, 50, 5000]), ageMinutes: pick([undefined, 0, 45, 60, 1800, 12_000]),
  }));
  const all = Array.from({ length: 80 }, (): Settings => ({
    ...DEFAULTS, hideAds: random() < 0.5, recruiters: pick(['all', 'all', 'hide', 'only'] as const), onlyHiring: random() < 0.2, hideActivity: random() < 0.3, useHeadline: random() < 0.3, headlineHide: pick(['', 'ceo', 'engineer*']),
    useWords: random() < 0.3, wordsOnly: pick(['', 'python', 'hiring']), types: { ...DEFAULTS.types, [pick(TYPE_KEYS)]: false }, minReactions: pick([null, 9, 50]), maxAgeMinutes: pick([null, 30, 60, 1440]),
  }));
  test('the answer depends only on the post and the settings, not on order or repetition', () => {
    const answers = all.map((s) => posts.map((p) => shouldShow(p, s)));
    expect(answers.flat().filter(Boolean).length).toBeGreaterThan(500);
    const backwards = [...all].reverse().map((s) => [...posts].reverse().map((p) => shouldShow(p, s)).reverse()).reverse();
    expect(backwards).toEqual(answers);
  });
  test('turning on one more filter never brings a post back', () => {
    for (const s of all) for (const p of posts) if (!shouldShow(p, s)) expect(shouldShow(p, { ...s, hideAds: true, hideActivity: true, onlyHiring: true, maxAgeMinutes: 1 })).toBe(false);
  });
});

describe('filter edge cases', () => {
  test('fancy letters, quotes and marks still match', () => {
    expect(isRecruiter('𝗧𝗲𝗰𝗵𝗻𝗶𝗰𝗮𝗹 𝗥𝗲𝗰𝗿𝘂𝗶𝘁𝗲𝗿 at Acme')).toBe(true);
    expect(isRecruiter('Ｓｅｎｉｏｒ ＨＲ')).toBe(true);
    expect(hasAny('I’m hiring', "i'm hiring")).toBe(true);
    expect(hasAny('किताब', 'क')).toBe(false);
    expect(hasAny('Tech\u00a0lead', 'tech lead')).toBe(true);
  });
  test('odd words do not break the match', () => {
    for (const words of ['(', '[a', '\\', '.*', '+', '?', ',,,', '***']) expect(() => hasAny('Plain text', words)).not.toThrow();
    expect(hasAny('Plain text', '.*')).toBe(false);
    expect(hasAny('C# and .NET', 'c#')).toBe(true);
    expect(hasAny('C# and .NET', '.net')).toBe(true);
  });
  test('ages, and headlines that look like one', () => {
    expect(['1d', '3d •', '1w • Edited •', '1yr •'].map(readAge)).toEqual([1440, 4320, 10_080, 525_600]);
    expect(['3D Artist', '3D', '5 M views', '10 Y in sales', '2 d animator'].map(readAge)).toEqual(Array(5).fill(undefined));
  });
  test('limits include their own number, and a zero counts', () => {
    expect([49, 50, 51].map((reactions) => shows({ reactions }, { minReactions: 50 }))).toEqual([false, true, true]);
    expect(shows({ reactions: 0 }, { minReactions: 1 })).toBe(false);
    expect(shows({ ageMinutes: undefined }, { maxAgeMinutes: 30 })).toBe(true);
  });
  test('filters add up, and hiding wins over looking for', () => {
    const s = { recruiters: 'hide' as const, useHeadline: true, headlineOnly: 'engineer', headlineHide: 'intern', useWords: true, wordsHide: 'crypto' };
    expect(shows({}, s)).toBe(true);
    expect(shows({ headline: 'Engineer, intern' }, s)).toBe(false);
    expect(shows({ headline: 'Engineer and Recruiter' }, s)).toBe(false);
    expect(shows({ text: 'Crypto news' }, s)).toBe(false);
    expect(shows({ headline: undefined }, s)).toBe(false);
  });
  test('ads and suggestions follow only their own switch', () => {
    expect(shows({ isAd: true, reactions: 0 }, { hideAds: false, minReactions: 5 })).toBe(true);
    expect(shows({ isSuggestion: true }, { hideAds: false })).toBe(true);
  });
  test('broken saved settings fall back', () => {
    for (const bad of [null, undefined, 'x', 7, {}, { types: null, recruiters: 'maybe' }]) expect(toSettings(bad)).toEqual(DEFAULTS);
  });
});
