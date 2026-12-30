import { describe, expect, test, vi } from 'vitest';
vi.mock('wxt/browser', () => ({ browser: {} }));
import { isFeedPath, readAge, readCount } from '../../lib/linkedin-adapter';
import { createPacer, roomFor } from '../../lib/pacer';
import { DEFAULTS, hasAny, isHiring, isRecruiter, parseCount, shouldShow, suggestChange, toSettings, TYPE_KEYS, WHO_KEYS, type PostFacts, type Settings } from '../../lib/settings';

const post = (p: Partial<PostFacts> = {}): PostFacts => ({
  isAd: false, isSuggestion: false, isActivity: false, headline: 'Software Engineer', who: 'second', text: 'Hello', types: ['text'], reactions: 10, comments: 2, ageHours: 5, ...p,
});
const shows = (p: Partial<PostFacts>, s: Partial<Settings>) => shouldShow(post(p), { ...DEFAULTS, ...s });

describe('recruiters', () => {
  test.each(['Technical Recruiter @ Acme', 'Lead Recruiter | Ex-Google', 'Talent Acquisition Specialist', 'Senior HR Manager', 'TA Partner at Acme', 'IT Recruitment', 'Headhunter', 'Talent at Acme', 'People | Talent @ Acme', 'Head of Talent', 'Product Hiring for Fullstack, Python', 'Building teams | Recruiters network', 'Human Resources'])('%s', (h) => expect(isRecruiter(h)).toBe(true));
  test.each(['Software Engineer', 'Working 24 hr shifts', 'CTO at Threads', 'Chris | Data', 'Metadata lead', 'Engineering Manager', 'I hire engineers', 'Hiring Engineers! Head of Engineering at Acme', 'We are hiring', 'Talent for design', 'Building talent tools at Acme'])('not %s', (h) => expect(isRecruiter(h)).toBe(false));
});

describe('hiring posts', () => {
  test.each([
    "We're hiring a Backend Engineer", 'We’re hiring!', '𝗪𝗲 𝗮𝗿𝗲 𝗵𝗶𝗿𝗶𝗻𝗴', 'Mindtickle IS HIRING! If you are dreaming', '🚀 Testsigma is Hiring | Backend Engineer | Bengaluru', "🚀 Moody's Corporation Hiring | Software Engineer",
    "I'm hiring for two founding engineer roles", 'Hiring: SDE 2 at Acme', 'Hiring for our Pune office', 'Come build with us #hiring', 'IIT Guys with 3-6 YOE, I have an open role for you', 'DM me your resume', 'Please share your updated CV',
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
    expect(shows({ text: "We're hiring", headline: 'Recruiter' }, { onlyHiring: true, hideRecruiters: true })).toBe(false);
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
  test('by default hides only ads and suggestions', () => {
    expect(shows({}, {})).toBe(true);
    expect(shows({ isActivity: true, who: undefined, headline: undefined, reactions: undefined }, {})).toBe(true);
    expect(shows({ isAd: true }, {})).toBe(false);
    expect(shows({ isSuggestion: true }, {})).toBe(false);
  });
  test('headline', () => {
    expect(shows({ headline: 'Technical Recruiter' }, { hideRecruiters: true })).toBe(false);
    expect(shows({ headline: undefined }, { hideRecruiters: true })).toBe(true);
    expect(shows({}, { useHeadline: true, headlineOnly: 'engineer' })).toBe(true);
    expect(shows({ headline: 'Poet' }, { useHeadline: true, headlineOnly: 'engineer' })).toBe(false);
    expect(shows({ headline: 'Poet' }, { useHeadline: false, headlineOnly: 'engineer' })).toBe(true);
  });
  test('only recruiters', () => {
    const s = { onlyRecruiters: true };
    expect(shows({ headline: 'Technical Recruiter' }, s)).toBe(true);
    expect(shows({ headline: 'Software Engineer' }, s)).toBe(false);
    expect(shows({ headline: undefined, who: 'page' }, s)).toBe(false);
    expect(shows({ headline: 'Recruiter', reactions: 3 }, { ...s, useReactions: true, minReactions: 10 })).toBe(false);
    expect(suggestChange([post(), post()], { ...DEFAULTS, ...s })).toMatch(/only recruiters/);
  });
  test('types mix: any one that is on is enough', () => {
    const types = { ...DEFAULTS.types, image: false };
    expect(shows({ types: ['image'] }, { types })).toBe(false);
    expect(shows({ types: ['image', 'link'] }, { types })).toBe(true);
  });
  test('numbers: what could not be read is not held against a post', () => {
    expect(shows({ reactions: 10 }, { useReactions: true, minReactions: 11 })).toBe(false);
    expect(shows({ reactions: undefined }, { useReactions: true, minReactions: 11 })).toBe(true);
    expect(shows({ ageHours: 168 }, { maxAgeHours: 24 })).toBe(false);
  });
  test('who', () => expect(shows({ who: 'third' }, { who: { ...DEFAULTS.who, third: false } })).toBe(false));
});

test('stops loading well before the page runs out of memory', () => {
  expect(roomFor(703e6)).toBe(55); // ran out at 77
  expect(roomFor(100e6)).toBe(30);
  expect(roomFor(4.3e9)).toBeGreaterThan(400);
});

test('the tip names the filter that hides the most', () => {
  const s = { ...DEFAULTS, hideRecruiters: true, useReactions: true, minReactions: 100 };
  expect(suggestChange([post(), post(), post({ headline: 'Recruiter', reactions: 500 })], s)).toMatch(/reactions/);
});
test('older saved settings gain new types', () => expect(toSettings({ types: { text: false } }).types).toMatchObject({ text: false, poll: true }));
test('reading', () => {
  expect(['1,247', '1.247', '1.2K', '\u200b', '57', '3M'].map(readCount)).toEqual([1247, 1247, 1200, 0, 57, 3e6]);
  expect(['5h •', '1w •', '2mo • Edited •', '30m •', '10,165 followers', '5 hidden tips'].map(readAge)).toEqual([5, 168, 1460, 0.5, undefined, undefined]);
  expect([parseCount('5k'), parseCount(''), parseCount('x')]).toEqual([5000, null, undefined]);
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
    isAd: random() < 0.1, isSuggestion: random() < 0.05, isActivity: random() < 0.4, headline: pick([undefined, 'Recruiter', 'Engineer', 'HR Lead', 'CEO']), who: pick([undefined, ...WHO_KEYS]),
    text: pick(['', 'We are hiring', 'Python tips']), types: [pick(TYPE_KEYS)], reactions: pick([undefined, 0, 9, 50, 5000]), comments: pick([undefined, 0, 3]), ageHours: pick([undefined, 1, 30, 200]),
  }));
  const all = Array.from({ length: 80 }, (): Settings => ({
    ...DEFAULTS, hideAds: random() < 0.5, hideRecruiters: random() < 0.3, onlyRecruiters: random() < 0.2, hideActivity: random() < 0.3, useHeadline: random() < 0.3, headlineHide: pick(['', 'ceo', 'engineer*']),
    useWords: random() < 0.3, wordsOnly: pick(['', 'python', 'hiring']), types: { ...DEFAULTS.types, [pick(TYPE_KEYS)]: false }, who: { ...DEFAULTS.who, [pick(WHO_KEYS)]: false }, useReactions: random() < 0.4, minReactions: pick([null, 9, 50]), maxAgeHours: pick([null, 24]),
  }));
  test('the answer depends only on the post and the settings, not on order or repetition', () => {
    const answers = all.map((s) => posts.map((p) => shouldShow(p, s)));
    expect(answers.flat().filter(Boolean).length).toBeGreaterThan(500);
    const backwards = [...all].reverse().map((s) => [...posts].reverse().map((p) => shouldShow(p, s)).reverse()).reverse();
    expect(backwards).toEqual(answers);
  });
  test('turning on one more filter never brings a post back', () => {
    for (const s of all) for (const p of posts) if (!shouldShow(p, s)) expect(shouldShow(p, { ...s, hideAds: true, hideActivity: true, hideRecruiters: true, maxAgeHours: 1 })).toBe(false);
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
    expect(['1d', '3d •', '1w • Edited •', '1yr •'].map(readAge)).toEqual([24, 72, 168, 8760]);
    expect(['3D Artist', '3D', '5 M views', '10 Y in sales', '2 d animator'].map(readAge)).toEqual(Array(5).fill(undefined));
  });
  test('limits include their own number, and a zero counts', () => {
    expect(shows({ reactions: 50 }, { useReactions: true, minReactions: 50, maxReactions: 50 })).toBe(true);
    expect([50, 200, 900].map((reactions) => shows({ reactions }, { useReactions: true, minReactions: 500, maxReactions: 100 }))).toEqual([false, true, false]);
    expect(shows({ reactions: 0 }, { useReactions: true, minReactions: 1 })).toBe(false);
    expect(shows({ reactions: 0 }, { useReactions: true, maxReactions: 0 })).toBe(true);
    expect(shows({ comments: 3 }, { useComments: true, maxComments: 2 })).toBe(false);
    expect(shows({ comments: 3 }, { useComments: false, maxComments: 2 })).toBe(true);
    expect(shows({ ageHours: 24 }, { maxAgeHours: 24 })).toBe(true);
    expect(shows({ ageHours: undefined }, { maxAgeHours: 24 })).toBe(true);
  });
  test('filters add up, and hiding wins over looking for', () => {
    const s = { hideRecruiters: true, useHeadline: true, headlineOnly: 'engineer', headlineHide: 'intern', useWords: true, wordsHide: 'crypto' };
    expect(shows({}, s)).toBe(true);
    expect(shows({ headline: 'Engineer, intern' }, s)).toBe(false);
    expect(shows({ headline: 'Engineer and Recruiter' }, s)).toBe(false);
    expect(shows({ text: 'Crypto news' }, s)).toBe(false);
    expect(shows({ headline: undefined }, s)).toBe(false);
  });
  test('ads and suggestions follow only their own switch', () => {
    expect(shows({ isAd: true, reactions: 0 }, { hideAds: false, useReactions: true, minReactions: 5 })).toBe(true);
    expect(shows({ isSuggestion: true }, { hideSuggestions: false })).toBe(true);
  });
  test('broken saved settings fall back', () => {
    for (const bad of [null, undefined, 'x', 7, {}, { types: null, who: null }]) expect(toSettings(bad)).toEqual(DEFAULTS);
  });
  test('typed numbers', () => {
    expect(['1.5k', '2M', ' 1,000 ', '0', '-5', '5kk', '1e3', '.5k'].map(parseCount)).toEqual([1500, 2e6, 1000, 0, undefined, undefined, undefined, 500]);
  });
});
