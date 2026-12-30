import { describe, expect, test, vi } from 'vitest';
vi.mock('wxt/browser', () => ({ browser: {} }));
import { isFeedPath, readAge, readCount } from '../../lib/linkedin-adapter';
import { createPacer, roomFor } from '../../lib/pacer';
import { DEFAULTS, hasAny, isRecruiter, parseCount, shouldShow, suggestChange, toSettings, type PostFacts, type Settings } from '../../lib/settings';

const post = (p: Partial<PostFacts> = {}): PostFacts => ({
  isAd: false, isSuggestion: false, isActivity: false, headline: 'Software Engineer', who: 'second', text: 'Hello', types: ['text'], reactions: 10, comments: 2, ageHours: 5, ...p,
});
const shows = (p: Partial<PostFacts>, s: Partial<Settings>) => shouldShow(post(p), { ...DEFAULTS, ...s });

describe('recruiters', () => {
  test.each(['Technical Recruiter @ Acme', 'Lead Recruiter | Ex-Google', 'Talent Acquisition Specialist', 'Senior HR Manager', 'TA Partner at Acme', 'IT Recruitment', 'Headhunter', 'Talent at Acme', 'People | Talent @ Acme', 'Head of Talent', 'Product Hiring for Fullstack, Python', 'Building teams | Recruiters network', 'Human Resources'])('%s', (h) => expect(isRecruiter(h)).toBe(true));
  test.each(['Software Engineer', 'Working 24 hr shifts', 'CTO at Threads', 'Chris | Data', 'Metadata lead', 'Engineering Manager', 'I hire engineers', 'Hiring Engineers! Head of Engineering at Acme', 'We are hiring', 'Talent for design', 'Building talent tools at Acme'])('not %s', (h) => expect(isRecruiter(h)).toBe(false));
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
