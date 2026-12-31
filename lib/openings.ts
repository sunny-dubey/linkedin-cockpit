/**
 * Turns posts that offer a job into openings: role, company, place, years, pay and how to apply.
 * Every fact is taken from the post's own words, by rules alone, so the same post always gives the same opening.
 * A fact that is not clear is left out, as a wrong one is worse than none. English only.
 */
import { CITIES, readJob } from './job';
import { isHiring, notStated, shouldShow, type PostFacts, type Settings } from './settings';
import { literal, plain } from './words';

/** `from` is the line of the post that says so. */
export interface Fact { value: string; from: string }
export type Contact = Fact & { kind: 'job' | 'link' | 'email' };
export interface Details {
  roles: Fact[];
  company?: Fact;
  place?: Fact;
  years?: Fact;
  pay?: Fact;
  contact?: Contact;
  /** Who could tell you more or refer you */
  ask: Fact[];
}
export interface Opening extends Details {
  /** The first post on the page that offers it. Stays the same while more posts come. */
  key: string;
  /** The newest post that offers it */
  id: string;
  by?: string;
  ageMinutes?: number;
  /** How many posts share the same job, or say exactly the same */
  posts: number;
  /** What you asked about and it does not say */
  unsaid: string[];
}
/** What the rules need to know about a post. */
export interface OpeningPost extends PostFacts { lines: string; name?: string; degree?: string; jobUrl?: string }

const MAX_VALUE = 80;
const PICTURES = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|\u200d|\ufe0f|\u20e3)+/gu;
const DASH = /[\u2010-\u2015\u2212]/g;
const tidy = (line: string) => plain(line).replace(DASH, '-').replace(/\*+/g, '').replace(PICTURES, ' ').replace(/\s+/g, ' ').trim();
/** Without what stands around a value: marks, an open bracket or a last comma. */
const trim = (value: string) => {
  const text = value.replace(/#(?=\p{L})/gu, '').replace(/\s+/g, ' ').replace(/^[\s:|,;.\-•·>#]+|[\s:|,;\-•·!.]+$/g, '').trim();
  return /\([^)]*$/.test(text) ? text.replace(/\s*\([^)]*$/, '') : text;
};

/** LinkedIn writes some titles twice, once for screen readers. */
const once = (value: string) => (value.length % 2 === 0 && value.slice(0, value.length / 2) === value.slice(value.length / 2) ? value.slice(0, value.length / 2) : value);

interface Line { text: string; raw: string }
const quote = (line: Line) => (line.raw.length > 160 ? `${line.raw.slice(0, 157)}…` : line.raw);
const fact = (value: string, line: Line): Fact => ({ value, from: quote(line) });

/** The value of the lines that start with one of these labels, such as "Company: Acme". */
const labelled = (lines: Line[], label: string, dash = String.raw`\s-`): Fact[] => {
  const pattern = new RegExp(String.raw`^\W*(?:\d+[.)]\s*)?(?:${label})\s*(?::|${dash})[\s:-]*(.+)$`, 'i');
  const found = new Map<string, Fact>();
  for (const line of lines) {
    const value = trim(line.text.match(pattern)?.[1] ?? '');
    if (value && value.length <= MAX_VALUE && /\p{L}/u.test(value) && !found.has(value.toLowerCase())) found.set(value.toLowerCase(), fact(value, line));
  }
  return [...found.values()];
};

// ---- Role ----

const NOUN = 'engineers?|developers?|programmers?|architects?|analysts?|scientists?|designers?|managers?|managing directors?|executives?|consultants?|specialists?|administrators?|admins?|coordinators?|associates?|assistants?|officers?|directors?|leads?|heads?|interns?|trainees?|accountants?|recruiters?|testers?|writers?|editors?|representatives?|advisors?|advisers?|supervisors?|technicians?|operators?|teachers?|trainers?|nurses?|doctors?|pharmacists?|controllers?|auditors?|strategists?|marketers?|researchers?|planners?|buyers?|cashiers?|drivers?|chefs?|sdr|bdr|sde|sre|cto|cfo|coo|ceo';
const HAS_NOUN = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${NOUN})(?![\p{L}\p{N}])`, 'iu');
const HIRING_LINE = /\b(?:hiring|job opportunity|job opening|job alert|vacancy|urgent requirement|immediate requirement)\b/i;
const NOT_ROLE = /\b(?:based on|available|as per|mentioned|below|multiple|several|various|we|we're|our|you|your|immediate|joiners?|required|who|hiring managers?|team members?)\b/i;
/** Where a role ends in a headline: "... in Singapore", "... at Acme", "... for our team". */
const cutRole = (text: string) => trim(text.split(/\s+\|\s+|[!?;]|,\s|\s-\s(?=\d)|\s(?:in|at|for|to|with|who|based|across|from|on|and join|is|are)\s/i)[0]!.replace(/\s*\((?:remote|hybrid|on-?site|contract|full[- ]time|part[- ]time|wfh|freshers?.*|m\/f.*)\)\s*$/i, ''));
const isRole = (text: string) => text.length >= 2 && text.length <= 70 && HAS_NOUN.test(text) && !NOT_ROLE.test(text) && text.split(' ').length <= 9;

function readRoles(lines: Line[], attached: Fact[], company?: Fact): Fact[] {
  if (attached[0]) return [attached[0]];
  const named = labelled(lines, '(?:job |new |open )?(?:title|position|role|designation|profile)|job role|opening|hiring for')
    .map(({ value, from }) => ({ value: trim(value.split(/\s\|\s/)[0]!), from }))
    
    .filter(({ value }) => value.length > 1 && value.split(' ').length <= 12 && !NOT_ROLE.test(value) && !/^(?:this|the|a|an|is)\b/i.test(value) && !/\.\s/.test(value));
  if (named.length) return named;
  // "Recrew AI | Product Marketing Manager", under a line that says who is hiring
  for (const line of company ? lines.slice(0, 6) : []) {
    const [first, second] = line.text.split(/\s\|\s/);
    if (second && same(first!) === same(company!.value) && isRole(trim(second))) return [fact(trim(second), line)];
  }
  for (const line of lines.slice(0, 5)) {
    const at = line.text.match(HIRING_LINE);
    if (!at) continue;
    // "WE'RE HIRING | Data Analyst", "Hiring a Data Analyst in Pune", "#hiring Data Analyst"
    const after = line.text.slice(at.index! + at[0].length).replace(/^(?:\s*(?:now|update|updates|alert|again|urgently|for|an?|our|the|experienced|skilled|[|:!.\-•\s]))+(?=\s|$|[^\p{L}])/iu, ' ');
    const value = cutRole(trim(after));
    if (isRole(value)) return [fact(value, line)];
  }
  for (const line of lines.slice(0, 8)) {
    // "looking for a skilled Full Stack Engineer": the words with a capital are the role.
    const said = line.text.match(/\b(?:looking for|seeking|to hire|hiring)\s+(?:an?\s+|our\s+)?(?:\p{Ll}[\p{L}-]*,?\s+){0,4}((?:(?:[\p{Lu}.][\p{L}\p{N}.+#/&-]*|-|of|and)\s+){0,6}[\p{Lu}][\p{L}\p{N}.+#/-]*)/u);
    const value = cutRole(said?.[1] ?? '');
    if (isRole(value)) return [fact(value, line)];
  }
  return [];
}

// ---- Company ----

const COMPANY_SAYS = /^\W*(\p{Lu}[^|:!?]{1,58}?)\s+(?:is|are)\s+(?:(?:now|once again|once|again|currently|actively|urgently|also|still)\s+)*(?:hiring|looking for|seeking|recruiting)\b/iu;
const NOT_COMPANY = /^(?:we|i|they|who|he|she|you|it|there|this|that|these|here|if|our|my|a|an|the|one|company|client|someone|everyone|nobody|many|most|companies|team|urgent|candidates?|recruiters?|startups?|anyone|not)\b|\b(?:client|companies|friend|team|network|you)\b|,\s/i;

function readCompany(lines: Line[], attached: Fact[]): Fact | undefined {
  if (attached[1]) return attached[1];
  const named = labelled(lines, '(?:company|organi[sz]ation|employer)(?: name)?').map((f) => ({ ...f, value: trim(f.value.split(/\s\|\s/)[0]!) }));
  if (named.length) return named.length === 1 ? named[0] : undefined;
  for (const line of lines.slice(0, 6)) {
    const value = trim(line.text.match(COMPANY_SAYS)?.[1] ?? '');
    if (value && /^[\p{Lu}\d]/u.test(value) && !NOT_COMPANY.test(value) && value.split(' ').length <= 7) return fact(value, line);
  }
  return undefined;
}

// ---- Place ----

const MODES: [string, RegExp][] = [
  ['Remote', /\bremote\b(?! (?:teams?|sensing|stakeholders|state|support|sites?|locations?))|\bwork from home\b|\bwfh\b/i],
  ['Hybrid', /\bhybrid\b/i],
  ['On-site', /\bon-?\s?site\b|\bwork from office\b|\bwfo\b|\bin[- ]office\b/i],
];
const KNOWN = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${[...CITIES].sort((a, b) => b.length - a.length).map(literal).join('|')})(?![\p{L}\p{N}])`, 'giu');
const NO_PLACE = /^(?:for\b|know|see|tbd|to be|as per|any\b|flexible$|open$|check|based on|depends)/i;

function readPlace(lines: Line[], attached: Fact[]): Fact | undefined {
  // Work mode counts only from lines about the job, not from the skills or the company's story.
  const about = lines.filter((line, i) => line.text.length < 90 && (i < 3 || /\b(?:locations?|work (?:mode|model|type|location|arrangement)|job type|employment|mode|remote option|sistem kerja)\b\s*[:-]/i.test(line.text)));
  const modes = MODES.filter(([, pattern]) => about.some((line) => pattern.test(line.text))).map(([name]) => name);
  const withMode = (f: Fact): Fact => {
    const extra = modes.filter((name) => !MODES.find(([n]) => n === name)![1].test(f.value));
    return extra.length === 1 && !MODES.some(([, p]) => p.test(f.value)) ? { ...f, value: `${f.value} (${extra[0]})` } : f;
  };
  if (attached[2]) return attached[2];
  const places = labelled(lines, '(?:job |work |office |preferred )?locations?|lokasi(?: kerja)?', '-').filter(({ value }) => !NO_PLACE.test(value));
  if (places.length === 1 || (places.length > 1 && places.length <= 3 && places.every((p) => same(p.value) === same(places[0]!.value)))) return withMode(places[0]!);
  if (places.length > 1) return { value: 'Several places', from: places.map((p) => p.from).slice(0, 3).join(' · ') };
  for (const line of lines.filter((l, i) => i < 3 && l.text.length < 140)) {
    const cities = [...new Map([...line.text.matchAll(KNOWN)].map(([city]) => [city.toLowerCase(), city])).values()];
    if (cities.length && cities.length <= 4) return withMode(fact(cities.join(', '), line));
  }
  for (const line of lines) {
    const value = trim(tidy(line.raw.match(/📍\s*([^|📍]{3,60})/u)?.[1] ?? ''));
    if (/^\p{Lu}/u.test(value) && !NO_PLACE.test(value) && !/:/.test(value)) return withMode(fact(value, line));
  }
  const mode = modes.length === 1 && about.find((line) => MODES.find(([n]) => n === modes[0])![1].test(line.text));
  return mode ? fact(modes[0]!, mode) : undefined;
}

// ---- Years, pay and how to apply ----

const say = ([from, to]: [number, number]) => {
  const n = (x: number) => String(Math.round(x * 10) / 10);
  return to === Infinity ? `${n(from)}+` : `${n(from)}–${n(to)}`;
};
const YEARS_LINE = /\d\s*\+?\s*(?:years?|yrs?|yoe|months?)\b|\b(?:experience|exp)\s*:|\bfreshers?\b|\bentry[- ]level\b/i;
function readYears(post: PostFacts, lines: Line[], oneRole: boolean): Fact | undefined {
  let ranges = readJob(post).years;
  if (new Set(ranges.map(say)).size > 3) ranges = [];
  const wide = ranges.length ? undefined : 'Differs by role';
  // "0-2 years (freshers too)" is 0-2.
  ranges = ranges.filter((a) => !ranges.some((b) => b[1] !== Infinity && b[1] - b[0] > a[1] - a[0] && b[0] <= a[0] && b[1] >= a[1]));
  if (oneRole) {
    // "5-8 years, with 3+ in sales" is 5-8, and "10+ years, 4+ as a manager" is 10+.
    const fresh = ranges.filter(([, to]) => to <= 1);
    const rest = ranges.filter(([, to]) => to > 1);
    const closed = rest.filter(([, to]) => to !== Infinity);
    const most = Math.max(...rest.map(([from]) => from));
    ranges = [...fresh, ...(closed.length ? closed : rest.filter(([from]) => from === most))];
  }
  const all = [...new Set(ranges.map(say))];
  const line = lines.find((l) => /^\W*(?:experience|exp)\b.*\d/i.test(l.text)) ?? lines.find((l) => YEARS_LINE.test(l.text));
  if (!line) return undefined;
  if (all.length) return fact(all[0] === '0+' ? 'Any experience' : `${all.join(', ')} years`, lines.find((l) => YEARS_LINE.test(l.text) && l.text.includes(all.at(-1)!.replace('–', '-').replace(/\+$/, ''))) ?? line);
  return wide && readJob(post).years.length ? fact(wide, line) : undefined;
}

const MONEY = String.raw`(?:₹|\brs\.?|\binr|\bpkr|\bsgd|\baed|\busd|\beur|\bgbp|[$€£])\s?\d[\d,.]*\s?(?:k|lpa|lakhs?|l|m)?\b`;
const AMOUNT = String.raw`${MONEY}(?:\s*(?:-|to)\s*(?:₹|rs\.?|inr|pkr|sgd|aed|usd|eur|gbp|[$€£])?\s?\d[\d,.]*\s?(?:k|lpa|lakhs?|l|m)?\b)?`;
const UP_TO = String.raw`(?:up\s?to\s+)?`;
const UNIT = String.raw`\s*(?:\/|per\s|an?\s|p\.?)?\s?(?:lpa|ctc|month|mo\b|year|yr\b|annum|annually|hour|hr\b|p\.?m\b|p\.?a\b)`;
const LPA = String.raw`(?:₹\s?)?\d+(?:\.\d+)?\s*(?:lpa\s*)?(?:(?:-|to)\s*(?:₹\s?)?\d+(?:\.\d+)?)?\s*\+?\s?(?:lpa|lakhs? per annum|lakhs? p\.?a)\b`;
const PAY_LABEL = /\b(?:salary|ctc|pay|package|stipend|compensation|budget|remuneration)\b[^:]{0,24}[:-]|\b(?:salary|stipend|ctc|package) (?:of|up to|upto)\b/i;
const NOT_PAY = /\b(?:fees?|deposit|bonus|charges?|revenue|funding|raised|valuation|turnover|budget of|managed?|sales of|worth)\b/i;
function readPay(lines: Line[]): Fact | undefined {
  const found = new Map<string, Fact>();
  for (const line of lines) {
    const amount = new RegExp(`${UP_TO}(?:${LPA}|${AMOUNT}(?:${UNIT})?)`, 'i').exec(line.text);
    if (!amount) continue;
    const sure = new RegExp(`${LPA}|${AMOUNT}${UNIT}`, 'i').test(line.text) || PAY_LABEL.test(line.text);
    if (!sure || (NOT_PAY.test(line.text) && !PAY_LABEL.test(line.text))) continue;
    const value = trim(amount[0]);
    if (!found.has(value.toLowerCase())) found.set(value.toLowerCase(), fact(value, line));
  }
  const all = [...found.values()];
  const main = all.find((f) => PAY_LABEL.test(tidy(f.from)));
  return main ?? (all.length === 1 ? all[0] : all.length ? { value: 'Several amounts', from: all.slice(0, 3).map((f) => f.from).join(' · ') } : undefined);
}

const URL_IN = /https?:\/\/[^\s)\]>,]+/gi;
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/giu;
const APPLY = /\b(?:apply|application|register|link below|form|jd link|job link)\b/i;
const NOT_APPLY = /\b(?:whatsapp|telegram|channel|follow|community|join (?:us|our|the|my)|newsletter|resume (?:tips|template)|course)\b/i;
function readContact(lines: Line[], post: OpeningPost): Contact | undefined {
  if (post.jobUrl) return { kind: 'job', value: post.jobUrl, from: post.attached ?? 'The attached LinkedIn job' };
  const links = new Map<string, Contact>();
  lines.forEach((line, i) => {
    const urls = line.text.match(URL_IN) ?? [];
    // "Apply here:" can stand on the line above its link.
    const about = APPLY.test(line.text.replace(URL_IN, ' ')) ? line.text : urls.length && !lines[i - 1]?.text.match(URL_IN) && !/\p{L}{3}/u.test(line.text.replace(URL_IN, ' ')) ? lines[i - 1]?.text ?? '' : '';
    if (!APPLY.test(about) || NOT_APPLY.test(about)) return;
    for (const url of urls) links.set(url, { kind: 'link', value: url.replace(/[.;:!?]+$/, ''), from: quote(line) });
  });
  // Several are for several jobs, so which one is yours is on the post itself.
  if (links.size === 1) return [...links.values()][0];
  if (links.size) return undefined;
  for (const line of lines) {
    const email = line.text.match(EMAIL)?.[0];
    if (email) return { kind: 'email', value: email.replace(/[.-]+$/, ''), from: quote(line) };
  }
  return undefined;
}

// ---- Who to ask ----

const LEGAL = /[\s,.]+(?:inc|llc|ltd|limited|pvt|private|corp|corporation|gmbh|plc|llp)\.?$/i;
/** Whether a headline says someone works at this company now: "Engineer @ Acme" or "Engineer at Acme", not "ex-Engineer @ Acme". */
export function worksAt(headline: string, company: string): boolean {
  let name = tidy(company);
  while (LEGAL.test(name)) name = name.replace(LEGAL, '');
  if (name.length < 2) return false;
  const at = new RegExp(String.raw`(?:@|(?<![\p{L}\p{N}])at)\s*${literal(name)}(?![\p{L}\p{N}])`, 'iu');
  return tidy(headline).split(/[|·•;]|,\s/).some((part) => at.test(part) && !/\b(?:ex|former(?:ly)?|previous(?:ly)?|prev|past|incoming|intern(?:ed)? (?:20)?\d\d)\b/i.test(part));
}
function readAsk(post: OpeningPost, company: Fact | undefined, parts: string[]): Fact[] {
  const found: Fact[] = [];
  if (company && post.headline && post.name && worksAt(post.headline, company.value))
    found.push({ value: `${post.name}${post.degree ? ` (${post.degree})` : ''}, who shared it, works there`, from: post.headline });
  // LinkedIn says so itself, below the attached job.
  const known = parts.slice(3).find((part) => /^\d[\d,]* (?:connections?|school alumni|alumni|company alumni)\b.*\bworks? here$/i.test(part));
  if (known) found.push({ value: known.replace(/here$/i, 'there'), from: known });
  return found;
}

// ---- Together ----

const known = new WeakMap<object, Details>();
/** Remembered, as this is asked again every second. */
export function readDetails(post: OpeningPost): Details {
  const before = known.get(post);
  if (before) return before;
  const lines = post.lines.split('\n').map((raw) => ({ raw, text: tidy(raw) })).filter((line) => line.text);
  // LinkedIn draws an attached job as its title, company and place.
  const parts = (post.attached ?? '').split(' | ').filter(Boolean);
  const attached = parts.length >= 2 ? parts.slice(0, 3).map((value) => ({ value: once(trim(value.split('(Verified job)').at(-1)!)), from: post.attached! })) : [];
  const company = readCompany(lines, attached);
  const roles = readRoles(lines, attached, company);
  const details: Details = {
    roles,
    company, place: readPlace(lines, attached), years: readYears(post, lines, roles.length === 1), pay: readPay(lines), contact: readContact(lines, post),
    ask: readAsk(post, company, parts),
  };
  known.set(post, details);
  return details;
}

/** Letters and numbers alone, so a copy with other pictures or spaces is the same. */
const same = (text: string) => plain(text).toLowerCase().replace(/https?:\/\/\S+/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
const keyOf = (id: string, post: OpeningPost) => {
  if (post.jobUrl) return post.jobUrl;
  const words = same(post.text);
  return words.length < 40 ? id : words;
};

/** Whether a post says enough to be worth a row. Most posts that do not name the employer are spam, or an agency's. */
const isOpening = ({ roles, company, place, years, pay, contact }: Details) => 
  !!company && (roles.length > 0 || [place, years, pay, contact].some(Boolean));

/** The openings in these posts, in the order of the page, with copies of a post as one. `vague` counts posts that offer a job but do not name the employer. */
export function listOpenings(posts: Iterable<[string, OpeningPost]>, s: Settings): { openings: Opening[]; vague: number } {
  const found = new Map<string, Opening>();
  let vague = 0;
  for (const [id, post] of posts) {
    if (post.isAd || post.isSuggestion || !isHiring(post) || !shouldShow(post, s)) continue;
    const details = readDetails(post);
    if (!isOpening(details)) {
      vague++;
      continue;
    }
    const key = keyOf(id, post);
    const first = found.get(key);
    if (!first) {
      found.set(key, { ...details, key: id, id, by: post.name, ageMinutes: post.ageMinutes, posts: 1, unsaid: notStated(post, s) });
      continue;
    }
    first.posts++;
    first.ask = [...first.ask, ...details.ask.filter((a) => !first.ask.some((b) => b.value === a.value))];
    if ((post.ageMinutes ?? Infinity) < (first.ageMinutes ?? Infinity)) Object.assign(first, { id, by: post.name, ageMinutes: post.ageMinutes });
  }
  return { openings: [...found.values()], vague };
}
