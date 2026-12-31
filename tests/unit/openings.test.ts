import { describe, expect, test, vi } from 'vitest';
vi.mock('wxt/browser', () => ({ browser: {} }));
import { listOpenings, readDetails, worksAt, type OpeningPost } from '../../lib/openings';
import { DEFAULTS } from '../../lib/settings';

const post = (lines: string, more: Partial<OpeningPost> = {}): OpeningPost => ({ isAd: false, isSuggestion: false, isActivity: false, types: ['text'], text: lines.replace(/\n/g, ' '), lines, ...more });
const read = (lines: string, more?: Partial<OpeningPost>) => {
  const { roles, company, place, years, pay, contact } = readDetails(post(lines, more));
  return { roles: roles.map((r) => r.value), company: company?.value, place: place?.value, years: years?.value, pay: pay?.value, contact: contact?.value };
};

test('reads a post with labels', () => {
  expect(read("🚀 WE'RE HIRING\n💼 Position: Data Engineer\n🏢 **Company:** Acme Pvt. Ltd.\n📍 𝗟𝗼𝗰𝗮𝘁𝗶𝗼𝗻: Pune, India\n🏢 Work Mode: Hybrid\nExperience: 2–4 Years\nSalary: ₹8–12 LPA\nApply here:\nhttps://lnkd.in/x1"))
    .toEqual({ roles: ['Data Engineer'], company: 'Acme Pvt. Ltd', place: 'Pune, India (Hybrid)', years: '2–4 years', pay: '₹8-12 LPA', contact: 'https://lnkd.in/x1' });
});

describe('role', () => {
  test.each([
    ["We're Hiring: Site Reliability Engineer (Remote)", 'Site Reliability Engineer'], ['WE ARE HIRING | Data & AI Engineer | Remote', 'Data & AI Engineer'], ["We're hiring an AI Engineer (Contract) in Oslo!", 'AI Engineer'],
    ['#hiring Backend Software Engineer', 'Backend Software Engineer'], ['Hi all\nWe are looking for a skilled Full Stack Engineer with strong experience', 'Full Stack Engineer'], ['Acme is hiring!\nAcme | Product Marketing Manager - Growth', 'Product Marketing Manager - Growth'],
  ])('%s', (text, role) => expect(read(text).roles).toEqual([role]));
  test.each(['WE ARE HIRING! | MULTIPLE EXPERTISE REQUIRED', 'We are hiring!\nJob Role: Based on available openings', 'We are hiring\nRole & Responsibilities:\nWrite code', "We're hiring. Join our team of engineers"])('none: %s', (text) => expect(read(text).roles).toEqual([]));
  test('several', () => expect(read('Hiring!\nPosition: Java Developer\nPosition: QA Engineer').roles).toEqual(['Java Developer', 'QA Engineer']));
});

describe('company', () => {
  test.each([['Micron Technology IS Hiring!', 'Micron Technology'], ['Acme Labs is urgently looking for engineers', 'Acme Labs']])('%s', (text, company) => expect(read(text).company).toBe(company));
  test.each(['We are hiring', 'Our client is hiring', 'A Mumbai-based company is looking for people', 'Everyone is hiring', 'Who is hiring?'])('none: %s', (text) => expect(read(text).company).toBeUndefined());
});

describe('place', () => {
  test.each([['Hiring\n📍 Mumbai (Remote) | 5 years', 'Mumbai (Remote)'], ['Hiring\nLocation-Hyd', 'Hyd'], ['Hiring Data Analyst | Remote', 'Remote'], ['Hiring\nLocation: #Noida #onsite', 'Noida onsite'], ['Hiring\nLocation: Pune\nLocation: Delhi', 'Several places']])('%s', (text, place) => expect(read(text).place).toBe(place));
  test.each(['Hiring\nLocation: As per the job requirement', 'Hiring\nYou will lead remote teams in a long line of text'])('none: %s', (text) => expect(read(text).place).toBeUndefined());
});

test('years: the main range of one job, and nothing false for many', () => {
  expect(read("We're Hiring | Security Engineer\n📍Pune | 7yrs-12yrs\n- Minimum of 4 years of experience in security").years).toBe('7–12 years');
  expect(read('Hiring: Tech Lead\n10+ years of experience, 4+ years as a manager').years).toBe('10+ years');
  expect(read('Hiring: Analyst\nExperience: Freshers / Experienced').years).toBe('Any experience');
  expect(read('Hiring!\nA - Experience: 1-3 years\nB - Experience: 5-8 years\nC - Experience: 3-5 years\nD - Experience: 1-5 years').years).toBe('Differs by role');
});

describe('pay', () => {
  test.each([['Salary: ₹5 LPA - ₹9 LPA + Incentives', '₹5 LPA - ₹9 LPA'], ['Compensation: Up to 20 LPA', 'Up to 20 LPA'], ['💰 $20–$25/Hour', '$20-$25/Hour'], ['Stipend: ₹9,000 Per Month', '₹9,000 Per Month']])('%s', (text, pay) => expect(read(`Hiring\n${text}`).pay).toBe(pay));
  test.each(['We raised $5M', 'Registration fee ₹1,000', 'Joining bonus ₹10,000', 'Manage a budget of $2M per year', 'Salary: as per experience'])('none: %s', (text) => expect(read(`Hiring\n${text}`).pay).toBeUndefined());
});

describe('how to apply', () => {
  test('one link to apply, not the ones to follow', () => expect(read('Hiring\nApply Now: https://lnkd.in/a\nhttps://lnkd.in/b\nWhatsApp channel, apply daily: https://lnkd.in/c').contact).toBe('https://lnkd.in/a'));
  test('none when each job has its own', () => expect(read('Hiring\nA apply: https://lnkd.in/a\nB apply: https://lnkd.in/b').contact).toBeUndefined());
  test('an address, without its full stop', () => expect(read('Hiring\nSend your CV to jobs@acme.co.in.').contact).toBe('jobs@acme.co.in'));
  test('an attached job comes first, with its own facts', () => {
    expect(read('Join us! jobs@acme.test', { hasJob: true, jobUrl: 'https://www.linkedin.com/jobs/view/1', attached: 'SRE (Verified job)SRE | Acme | Oslo (On-site)' })).toMatchObject({ roles: ['SRE'], company: 'Acme', place: 'Oslo (On-site)', contact: 'https://www.linkedin.com/jobs/view/1' });
  });
});

describe('the list', () => {
  const long = "We're hiring: Data Analyst\nCompany: Acme\nLocation: Pune\nSend your resume to jobs@acme.test today";
  const list = (posts: OpeningPost[], settings = {}) => listOpenings(posts.map((p, i): [string, OpeningPost] => [`p${i}`, p]), { ...DEFAULTS, ...settings });
  test('copies are one, and the newest is shown', () => {
    const { openings } = list([post(long, { ageMinutes: 60, name: 'A' }), post(`🚀 ${long}!!`, { ageMinutes: 5, name: 'B' }), post(long.replace('Pune', 'Delhi'), { ageMinutes: 1 })]);
    expect(openings.map((o) => [o.key, o.id, o.by, o.posts])).toEqual([['p0', 'p1', 'B', 2], ['p2', 'p2', undefined, 1]]);
  });
  test('leaves out what is hidden, no job, or hardly says anything', () => {
    expect(list([post('Five resume tips'), post("We're hiring: Data Analyst\nLocation: Pune\nEmail jobs@acme.test"), post(long, { isAd: true })])).toEqual({ openings: [], vague: 1 });
    expect(list([post(`${long}\nExperience: 8+ years`)], { useFit: true, myYears: 2 }).openings).toHaveLength(0);
    expect(list([post(long)], { useFit: true, myYears: 2 }).openings[0]!.unsaid).toEqual(['years']);
  });
  test('the same LinkedIn job is one row, with everyone you can ask', () => {
    const job = { hasJob: true, jobUrl: 'https://www.linkedin.com/jobs/view/1', attached: 'SRE | Acme Inc. | Oslo | 4 connections work here' };
    const { openings } = list([post('Join us', { ...job, name: 'Ann', degree: '2nd', headline: 'SRE @ Acme' }), post('Great role', { ...job, name: 'Bo', headline: 'Coach' })]);
    expect(openings).toHaveLength(1);
    expect(openings[0]).toMatchObject({ posts: 2, ask: [{ value: 'Ann (2nd), who shared it, works there', from: 'SRE @ Acme' }, { value: '4 connections work there' }] });
  });
  test('a job title that LinkedIn writes twice', () => expect(read('Join us', { attached: 'Data AnalystData Analyst | Acme | Oslo' }).roles).toEqual(['Data Analyst']));
  test('gives the same answer every time', () => {
    const make = () => list([post(long), post(`${long}\nSalary: 4 LPA`)]);
    expect(make()).toEqual(make());
  });
});

describe('works at', () => {
  test.each([['Backend Engineer · Java · Building Scalable Systems @ Loyalty Juggernaut', 'Loyalty Juggernaut'], ['Engineer at Acme | ex-Google', 'Acme Pvt. Ltd.'], ['Engineer @Acme', 'Acme'], ['CTO at C3.ai', 'C3.ai']])('%s', (headline, company) => expect(worksAt(headline, company)).toBe(true));
  test.each([['Engineer @Aindra | ex-SDE @NATS', 'NATS'], ['Former engineer at Acme', 'Acme'], ['Engineer at Acmetric', 'Acme'], ['I look at Acme-like things', 'Metal'], ['Acme fan', 'Acme'], ['Great at sales', 'Sal']])('not: %s, %s', (headline, company) => expect(worksAt(headline, company)).toBe(false));
});
