/** Reads what a job post asks for, from its words alone, so the same post always gives the same answer. English only. */
import { hasAny, literal, plain, wordList } from './words';

/** From and to, in years. */
type Range = [number, number];
export interface JobFacts {
  /** One for each job or requirement. Empty when the post does not say. */
  years: Range[];
  /** Whether it names a place, even one we don't know. "India" or "multiple locations" is too wide to rule a city out. */
  place: boolean;
  remote: boolean;
  /** Whether it names any skill. */
  skills: boolean;
}

// ---- Years ----

const NUMBER = String.raw`(?<![\d.,₹$€£])(\d{1,2}(?:\.\d)?)`;
const SPAN = String.raw`${NUMBER}\s*(\+)?(?:\s*(?:years?|yrs?)?\s*(?:-|to)\s*(\d{1,2}(?:\.\d)?)\s*(\+)?)?`;
const LABEL = /\b(?:experience|exp|yoe)(?: (?:required|needed|level|range))?\s*[:-]+\s*/gi;
const LABELLED = new RegExp(String.raw`${SPAN}\s*(years?|yrs?|yoe|months?)?`, 'gi');
const FRESH = /\b(?:freshers?|fresh graduates?)\b/i;
const ENTRY = /\bentry[- ]level\b/i;
const NOT_FRESH = /\b(?:no|not(?: for)?|except) freshers?\b|\bfreshers?,? (?:please )?(?:do not|don't|excuse|cannot|can't|need not)\b|\bfreshers?\W+(?:and |or )?(?:(?:working|experienced) )?professionals?\b/i;
const FRESH_YEARS: Range = [0, 1];
const ENTRY_YEARS: Range = [0, 2];
/** In a sentence it needs a "+", a range, or words such as "of experience", as "5 years ago" is not a requirement. */
const SAID = new RegExp(String.raw`(\b(?:past|last|next|every|within|in|aged?|for the)\s+)?${SPAN}\s*(?:years?|yrs?|yoe)\b(?!\s*(?:ago|old|contract|bond|warranty|anniversary|in business))('?\s*(?:of|in|as|with|experience|exp|relevant|hands-on|work)\b)?`, 'gi');

const range = (from: string, plus?: string, to?: string, toPlus?: string, unit = ''): Range => {
  const size = /^mo/i.test(unit) ? 1 / 12 : 1;
  // "3 years of experience" means at least that.
  return [Number(from) * size, to && !toPlus && !plus ? Number(to) * size : Infinity];
};

function readYears(text: string): Range[] {
  const found: Range[] = [];
  for (const label of text.matchAll(LABEL)) {
    const rest = text.slice(label.index + label[0].length);
    const near = rest.slice(0, 40);
    const upTo = near.match(/^\W*freshers? (?:to|-) (\d{1,2})/i);
    if (upTo) {
      found.push([0, Number(upTo[1])]);
      continue;
    }
    // "Freshers / Experienced" is anyone.
    if (/^\W*(?:freshers?\W+(?:and |or )?experienced|experienced\W+(?:and |or )?freshers?|any\b)/i.test(near)) {
      found.push([0, Infinity]);
      continue;
    }
    for (const m of near.matchAll(LABELLED)) {
      // Without "years" it only counts right after the label, as in "Exp: 3-5".
      if (!m[5] && (m.index > 1 || !(m[2] || m[3]))) continue;
      found.push(range(m[1]!, m[2], m[3], m[4], m[5]));
      break; // what follows is about something else, such as "Duration: 6 months"
    }
    if (FRESH.test(near.slice(0, 25))) found.push(FRESH_YEARS);
    if (ENTRY.test(near.slice(0, 25))) found.push(ENTRY_YEARS);
  }
  if (found.length) return found;
  for (const m of text.matchAll(SAID)) {
    const asked = m[3] || m[4] || m[6];
    // "Our 30 years of experience" is about the company.
    if (m[1] || !asked || Number(m[2]) > 20) continue;
    found.push(range(m[2]!, m[3], m[4], m[5]));
  }
  if (FRESH.test(text) && !NOT_FRESH.test(text)) found.push(FRESH_YEARS);
  if (ENTRY.test(text)) found.push(ENTRY_YEARS);
  return found;
}

// ---- Place ----

/** The same place under other names. */
const SAME_PLACE = [
  'bengaluru, bangalore, blr', 'gurugram, gurgaon', 'mumbai, bombay', 'chennai, madras', 'kolkata, calcutta', 'kochi, cochin', 'thiruvananthapuram, trivandrum',
  'visakhapatnam, vizag', 'vadodara, baroda', 'mysuru, mysore', 'mangaluru, mangalore', 'new york, nyc', 'san francisco, bay area', 'hyderabad, secunderabad',
];
const WIDER: Record<string, string> = { ncr: 'delhi, noida, gurugram, gurgaon, ghaziabad, faridabad, ncr', 'delhi ncr': 'delhi, noida, gurugram, gurgaon, ghaziabad, faridabad, ncr' };
/** Known even without "Location:" in front. */
export const CITIES = [
  ...SAME_PLACE, 'delhi, new delhi, noida, ghaziabad, faridabad, pune, ahmedabad, gandhinagar, surat, rajkot, jaipur, indore, bhopal, nagpur, nashik, thane, lucknow, kanpur, chandigarh, mohali, coimbatore, madurai, bhubaneswar, patna, ranchi, raipur, guwahati, goa, varanasi',
  'london, manchester, dublin, berlin, munich, hamburg, amsterdam, paris, madrid, barcelona, lisbon, zurich, stockholm, copenhagen, warsaw, krakow, prague, vienna, milan, dubai, abu dhabi, riyadh, doha, singapore, kuala lumpur, jakarta, manila, bangkok, hanoi, tokyo, seoul, hong kong, sydney, melbourne, toronto, vancouver, montreal, boston, chicago, seattle, austin, dallas, houston, atlanta, denver, los angeles, san diego, san jose, washington',
].flatMap(wordList);
const KNOWN_PLACE = new RegExp(String.raw`(?:\b(?:in|at)|[|,(•·:/@-])\s*(?:${CITIES.join('|')})(?![\p{L}\p{N}])`, 'iu');
/** How LinkedIn writes it on an attached job: "Oslo (On-site)". */
const ON_JOB = /\|\s*(\p{Lu}[^|()]*)\((?:on-site|hybrid|remote)\)/giu;
const PLACE_LABEL = /(?:\b(?:job |work |office |preferred )?locations?\s*[:-]+|📍(?!\W*(?:\w+ )?locations?\s*[:-]))\s*([^📍]{2,60})/giu;
/** What may stand after "Location:" without naming a place. */
const WIDE = /^(?:[\s,|/()&•·:*-]|(?:remote|hybrid|on-?\s?site|onsite|in[- ]office|work from (?:home|office)|wfh|wfo|flexible|india|pan[- ]india|multiple|various|any|all|anywhere|worldwide|global|locations?|cities|across|or|and|in|the)\b)+/i;
const REMOTE = /\bremote(?:ly)?\b(?! (?:sensing|teams?|stakeholders|colleagues|locations?|sites?|support))|#remote\w*|\bwork[- ]?from[- ]?home\b|\bwfh\w*/i;
const NOT_REMOTE = /\b(?:not|no|non)[- ](?:a )?(?:remote|work from home|wfh)\b/i;

function namesPlace(text: string): boolean {
  if (KNOWN_PLACE.test(text)) return true;
  for (const [, value] of text.matchAll(ON_JOB)) if (value!.replace(WIDE, '').trim()) return true;
  for (const [, value] of text.matchAll(PLACE_LABEL)) {
    const wide = value!.match(WIDE)?.[0] ?? '';
    // "Remote, Lisbon" goes on with a place. "Remote What you'll do" goes on with the next line.
    if (/\p{L}/u.test(wide) && !/[,|/(&-]\s*$/.test(wide)) continue;
    // A place starts with a capital, or a letter of a script without them. "Location: see below" does not.
    if (/^[\p{Lu}\p{Lo}]/u.test(value!.slice(wide.length))) return true;
  }
  return false;
}

/** Your places with their other names. */
const placeWords = (typed: string) =>
  wordList(typed).map((p) => WIDER[p.toLowerCase()] ?? SAME_PLACE.find((names) => wordList(names).includes(p.toLowerCase())) ?? p).join(', ');

// ---- Skills ----

const SAME_SKILL = [
  'go, golang', 'javascript, js, java script', 'typescript, ts', 'kubernetes, k8s', 'postgres, postgresql', 'node, node.js, nodejs', 'react, react.js, reactjs', 'angular, angularjs, angular.js',
  'vue, vue.js, vuejs', 'next.js, nextjs', 'machine learning, ml', 'artificial intelligence, ai', 'aws, amazon web services', 'gcp, google cloud', 'spring, spring boot, springboot', '.net, dotnet, asp.net, .net core',
  'mongodb, mongo', 'c#, csharp', 'c++, cpp', 'power bi, powerbi', 'ci/cd, cicd', 'nlp, natural language processing', 'llm, large language model', 'rest, rest api, restful', 'ui, user interface', 'ux, user experience',
];
/** To tell whether a post says what it wants, in many kinds of work. */
const SKILLS = [
  ...SAME_SKILL.filter((s) => !/^(?:go|artificial|rest|ui|ux|node|spring),/.test(s)),
  'golang, node.js, nodejs, spring boot, springboot, java, python, ruby, rails, php, laravel, django, flask, fastapi, kotlin, swiftui, flutter, android, ios, html, css, sql, mysql, oracle, redis, kafka, rabbitmq, docker, terraform, ansible, jenkins, linux, azure, pyspark, apache spark, hadoop, airflow, databricks, snowflake, tableau, pandas, pytorch, tensorflow, langchain, selenium, playwright, cypress, junit, graphql, microservices, devops, salesforce, sap, servicenow, figma, photoshop, illustrator, canva, premiere pro, after effects, autocad, solidworks',
  'ms excel, microsoft excel, advanced excel, tally, gst, taxation, financial modelling, financial modeling, seo, sem, google ads, meta ads, performance marketing, content marketing, email marketing, social media marketing, copywriting, hubspot, google analytics, crm, lead generation, cold calling, business development, b2b sales, inside sales, account management, product management, project management, scrum, jira, payroll, data analysis, data entry, supply chain, procurement',
].flatMap(wordList);
const SKILLS_LABEL = /\b(?:(?:key |required |technical |must[- ]have |core )?skills?|tech(?:nology)? stack|technologies)\s*[:-]/i;

const ANY_SKILL = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${SKILLS.map(literal).join('|')})(?![\p{L}\p{N}])`, 'giu');
/** One word can be there by chance, as in "an Oracle partner". */
const listsSkills = (text: string) => SKILLS_LABEL.test(text) || new Set((text.match(ANY_SKILL) ?? []).map((s) => s.toLowerCase())).size > 1;

/** "Go", "R", "C" or "AI" only with a capital, or "go to the link" would be a skill. */
const SHORT = /^[a-z]{1,2}$/i;
const shortWord = (word: string) => new RegExp(String.raw`(?<![\p{L}\p{N}&.'])(?:${literal(word.toUpperCase())}|${literal(word[0]!.toUpperCase() + word.slice(1).toLowerCase())})(?![\p{L}\p{N}+#&]|['’]| (?:to|the|ahead|beyond|through|for|on|with|and see)\b)`, 'u');
function namesSkill(text: string, typed: string): boolean {
  const words = wordList(typed).flatMap((s) => wordList(SAME_SKILL.find((names) => wordList(names).includes(s.toLowerCase())) ?? s));
  return hasAny(text, words.filter((s) => !SHORT.test(s)).join(', ')) || words.some((s) => SHORT.test(s) && shortWord(s).test(text));
}

// ---- Together ----

/** Dashes and bold marks as people mean them. */
const tidy = (text: string) => plain(text).replace(/[‐-―−]/g, '-').replace(/\*+/g, '');

export interface JobPost {
  text: string;
  /** The title, company and place on an attached LinkedIn job. */
  attached?: string;
}
interface Known extends JobFacts { words: string; wish?: string; answers: Partial<Record<Part, Answer>> }
const read = new WeakMap<JobPost, Known>();
/** Remembered, as this is asked again on every change of the page. */
export function readJob(post: JobPost): Known {
  const known = read.get(post);
  if (known) return known;
  const words = tidy(post.attached ? `${post.text} | ${post.attached}` : post.text);
  const facts = { words, answers: {}, years: readYears(words), place: namesPlace(words), remote: REMOTE.test(words) && !NOT_REMOTE.test(words), skills: listsSkills(words) };
  read.set(post, facts);
  return facts;
}

/** What you look for. Each part that is empty asks nothing. */
export interface Wish { years: number | null; places: string; remote: boolean; skills: string }
export type Answer = 'fits' | 'other' | 'unsaid';
export const PARTS = ['years', 'place', 'skills'] as const;
export type Part = (typeof PARTS)[number];

function answer(job: Known, { years, places, remote, skills }: Wish, part: Part): Answer | undefined {
  if (part === 'years') {
    if (years === null) return undefined;
    return !job.years.length ? 'unsaid' : job.years.some(([from, to]) => years >= from && years <= to) ? 'fits' : 'other';
  }
  if (part === 'place') {
    if (!wordList(places).length && !remote) return undefined;
    if ((remote && job.remote) || hasAny(job.words, placeWords(places))) return 'fits';
    return job.place || job.remote ? 'other' : 'unsaid';
  }
  if (!wordList(skills).length) return undefined;
  return namesSkill(job.words, skills) ? 'fits' : job.skills ? 'other' : 'unsaid';
}

/** Whether one of the jobs in a post fits a part of your wish. undefined when you ask nothing. */
export function compare(post: JobPost, wish: Wish, part: Part): Answer | undefined {
  const job = readJob(post);
  const key = JSON.stringify([wish.years, wish.places, wish.remote, wish.skills]);
  if (job.wish !== key) {
    job.wish = key;
    job.answers = Object.fromEntries(PARTS.map((p) => [p, answer(job, wish, p)]));
  }
  return job.answers[part];
}
