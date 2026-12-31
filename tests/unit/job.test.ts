import { describe, expect, test, vi } from 'vitest';
vi.mock('wxt/browser', () => ({ browser: {} }));
import { compare, readJob, type Wish } from '../../lib/job';

const NOTHING: Wish = { years: null, places: '', remote: false, skills: '' };
const years = (text: string) => readJob({ text }).years;
const ask = (part: 'years' | 'place' | 'skills', wish: Partial<Wish>) => (text: string) => compare({ text }, { ...NOTHING, ...wish }, part);

describe('years of experience', () => {
  // As real posts word them.
  test.each<[string, [number, number][]]>([
    ['💼 Experience: 5–8 Years 💻 Key', [[5, 8]]], ['#Experience: 0 to 1 years Qualifications', [[0, 1]]], ['Experience: Preferably 12+ years of relevant', [[12, Infinity]]],
    ['𝗘𝘅𝗽𝗲𝗿𝗶𝗲𝗻𝗰𝗲: 2–4 Years', [[2, 4]]], ['**Experience:** 3+ Years', [[3, Infinity]]], ['Exp: 3-5 | Pune', [[3, 5]]], ['Experience: 2 years to 8 Year in Sales', [[2, 8]]],
    ['Experience: Freshers to 4 Years', [[0, 4]]], ['Experience: Freshers Only', [[0, 1]]], ['Experience: Entry level', [[0, 2]]], ['Experience: Freshers / 0–6 months', [[0, 0.5], [0, 1]]],
    ['Experience: 7–11 Years Duration: 6 Months', [[7, 11]]], ['Experience: Senior-Level', []],
    ['with 1–3 years of experience in the', [[1, 3]]], ['Requirements: 5+ years in Backend, 2+ years as a Tech Lead', [[5, Infinity], [2, Infinity]]], ['Minimum 6 years of experience', [[6, Infinity]]],
    ['a role for freshers', [[0, 1]]], ['We need seniors, no freshers', []], ['Perfect for Students, Freshers & Professionals.', []], ['ETL Developer – 5+ Years | Noida', [[5, Infinity]]],
    ['I joined 5 years ago', []], ['Growing for the past 10 years', []], ['We bring 30 years of experience', []], ['A 2 years bond', []], ['Aged 18-25 years', []], ['2026 batch, ₹12 LPA', []], ['Queues explained', []],
  ])('%s', (text, found) => expect(years(text)).toEqual(found));

  test('one job that fits is enough, and both ends count', () => {
    const at = (n: number) => ask('years', { years: n });
    expect([0, 1, 2, 5, 6].map((n) => at(n)('Experience: 1–5 Years'))).toEqual(['other', 'fits', 'fits', 'fits', 'other']);
    expect([2, 3, 20].map((n) => at(n)('3+ years of experience'))).toEqual(['other', 'fits', 'fits']);
    expect(at(2)('SRE - Experience: 8+ years. Intern - Experience: 0-2 years')).toBe('fits');
    expect(at(2)('We are hiring')).toBe('unsaid');
  });
});

describe('place', () => {
  const pune = ask('place', { places: 'Pune, Bangalore' });
  test.each(['Location: Pune', '📍 Bengaluru, Karnataka', '#PUNE #Java', 'Locations: Chennai | Pune | Noida', 'our BLR office', 'Location: 𝗣𝘂𝗻𝗲'])('fits: %s', (text) => expect(pune(text)).toBe('fits'));
  test.each(['Location: Da Nang, Vietnam', '📍 Location: Ongole, Andhra Pradesh', '📍 Varanasi, Uttar Pradesh', 'We need a nurse in Chicago, IL', 'Remote, Lisbon', 'Location: Remote', 'Work from home', 'Business Analyst | Hyderabad'])('elsewhere: %s', (text) => expect(pune(text)).toBe('other'));
  test.each(['We are hiring', 'Location: India', 'Location: PAN India | Multiple locations', 'Work Location: On-site / Hybrid (flexible) What You Will Do', 'Location: see below', 'Our London-born founder'])('unclear: %s', (text) => expect(pune(text)).toBe('unsaid'));
  test('remote counts only when you say so', () => {
    const remote = ask('place', { places: 'Pune', remote: true });
    expect(['Location: Remote', '#RemoteJobs', 'WFH role', 'Pune, on-site', 'Location: Delhi', 'Not a remote role. Location: Delhi', 'You lead remote teams. Location: Delhi', 'Hello'].map(remote)).toEqual(['fits', 'fits', 'fits', 'fits', 'other', 'other', 'other', 'unsaid']);
    expect(ask('place', { remote: true })('Location: Pune')).toBe('other');
  });
  test('other names of a place', () => {
    expect(ask('place', { places: 'gurgaon' })('📍 Gurugram')).toBe('fits');
    expect(ask('place', { places: 'Delhi NCR' })('Location: Noida')).toBe('fits');
    expect(ask('place', { places: 'Bengaluru' })('Bangalore office')).toBe('fits');
  });
});

describe('skills', () => {
  const go = ask('skills', { skills: 'go, kubernetes' });
  test.each(['Backend in Go and Postgres', 'Golang developer', 'You know K8s', 'Skills: GO'])('fits: %s', (text) => expect(go(text)).toBe('fits'));
  test.each(['Skills: Java, Spring', 'Python and Django', 'Lead generation and cold calling'])('other: %s', (text) => expect(go(text)).toBe('other'));
  test.each(['We are hiring', 'Go to the link', "Let's go!", 'We excel at this', 'An Oracle partner'])('unsaid: %s', (text) => expect(go(text)).toBe('unsaid'));
  test('names that hold signs or other names', () => {
    expect(ask('skills', { skills: 'java' })('Skills: JavaScript')).toBe('other');
    expect(ask('skills', { skills: 'C' })('Skills: C++, C#')).toBe('other');
    expect(ask('skills', { skills: 'c++' })('Skills: C++')).toBe('fits');
    expect(ask('skills', { skills: '.net' })('ASP.NET developer')).toBe('fits');
    expect(ask('skills', { skills: 'react' })('We use React.js')).toBe('fits');
  });
});

test('an empty wish asks nothing', () => {
  for (const part of ['years', 'place', 'skills'] as const) expect(compare({ text: 'Experience: 5 years, Pune, Java' }, NOTHING, part)).toBeUndefined();
});
