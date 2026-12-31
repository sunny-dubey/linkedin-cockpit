import { browser } from 'wxt/browser';
import { offersJob } from './hiring';
import { compare, PARTS, type Part } from './job';
import type { Opening } from './openings';
import { hasAny, plain, wordList } from './words';

export { hasAny, wordList };

// ---- What we know about a post ----

export const TYPE_KEYS = ['text', 'image', 'video', 'document', 'link', 'job', 'repost'] as const;
export type PostType = (typeof TYPE_KEYS)[number];
export const TYPE_NAMES: Record<PostType, string> = {
  text: 'Text only', image: 'Images', video: 'Videos', document: 'Documents', link: 'Links and articles', job: 'Attached jobs', repost: 'Reposts',
};

/** undefined means LinkedIn did not show it, or we could not read it. */
export interface PostFacts {
  isAd: boolean;
  /** Not a post: people to follow, and the like. */
  isSuggestion: boolean;
  /** In your feed only because of someone else, such as "Asha likes this". */
  isActivity: boolean;
  headline?: string;
  /** In a repost: the headline of who wrote the post inside it. */
  originalHeadline?: string;
  text: string;
  types: PostType[];
  /** Whether a LinkedIn job is attached, also to the post it reposts. */
  hasJob?: boolean;
  /** The words on that job. */
  attached?: string;
  reactions?: number;
  /** As LinkedIn says it, which rounds down: "1d" is a post of 24 to 48 hours old. */
  ageMinutes?: number;
}

// ---- Settings ----

export const RECRUITER_CHOICES = ['all', 'hide', 'only'] as const;
export interface Settings {
  /** Also "Recommended for you" and other boxes that are not posts. */
  hideAds: boolean;
  hideActivity: boolean;
  onlyHiring: boolean;
  recruiters: (typeof RECRUITER_CHOICES)[number];
  /** The job you look for, for the search button. It filters nothing by itself. */
  role: string;
  /** Hides job posts that ask for something else than the four below. */
  useFit: boolean;
  myYears: number | null;
  myPlaces: string;
  myRemote: boolean;
  mySkills: string;
  /** null means any age */
  maxAgeMinutes: number | null;
  /** A filter that is off keeps its words but hides nothing. */
  useWords: boolean;
  wordsHide: string;
  wordsOnly: string;
  /** null means any number */
  minReactions: number | null;
  useHeadline: boolean;
  headlineHide: string;
  headlineOnly: string;
  types: Record<PostType, boolean>;
}

const allOn = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, true])) as Record<K, boolean>;

export const DEFAULTS: Settings = {
  role: '',
  useFit: false, myYears: null, myPlaces: '', myRemote: false, mySkills: '',
  hideAds: false, hideActivity: false, onlyHiring: false, recruiters: 'all', maxAgeMinutes: null,
  useWords: false, wordsHide: '', wordsOnly: '',
  minReactions: null,
  useHeadline: false, headlineHide: '', headlineOnly: '',
  types: allOn(TYPE_KEYS),
};

/** Everything shows again. Your words are kept for the next time you turn their filter on. */
export const resetFilters = (s: Settings): Settings => ({
  ...DEFAULTS, role: s.role, myYears: s.myYears, myPlaces: s.myPlaces, myRemote: s.myRemote, mySkills: s.mySkills, headlineHide: s.headlineHide, headlineOnly: s.headlineOnly, wordsHide: s.wordsHide, wordsOnly: s.wordsOnly,
});

// ---- Words ----

const RECRUITER_WORDS = 'recruiter, recruiting, recruitment, talent acquisition, talent partner, talent sourcer, talent scout, talent specialist, talent advisor, talent lead, talent consultant, head of talent, tech hiring, technical hiring, IT hiring, leadership hiring, product hiring for, technical sourcer, sourcing specialist, headhunter, head hunter, staffing, human resource, people partner, HRBP';
/** "Talent at Acme" or "Talent | Acme": the job itself, unlike "Talent for design". */
const TALENT_JOB = /(?:^|[|•·,&–-])\s*talent\s*(?:at\s|[@|•·,&–-]|$)/i;
/** Whether a headline is a recruiter's. "HR" and "TA" count only in capitals, as "hr" is also short for hour. */
export function isRecruiter(headline: string) {
  // "A recruiter's judgement for every application" and "AI for recruiters" are about recruiters, not by one.
  const text = plain(headline).replace(/\brecruiter(?:'s|s')(?!\p{L})|\b(?:for|helping|helps) (?:\p{L}+ )?recruiters?\b/giu, ' ');
  return hasAny(text, RECRUITER_WORDS) || TALENT_JOB.test(text) || /(?<![\p{L}\p{N}])(HR|TA)(?![\p{L}\p{N}])/u.test(text);
}

/** A repost counts as from both: who shared it, and who wrote it. */
const headlines = (p: PostFacts) => [p.headline, p.originalHeadline].filter((h): h is string => !!h);
const byRecruiter = (p: PostFacts) => headlines(p).some(isRecruiter);

const hiring = new WeakMap<PostFacts, boolean>();
/** Whether a post offers a job, whoever wrote it. Remembered, as this is asked again on every change of the page. */
export function isHiring(post: PostFacts): boolean {
  const known = hiring.get(post);
  if (known !== undefined) return known;
  const found = !!post.hasJob || post.types.includes('job') || offersJob(plain(post.text), byRecruiter(post));
  hiring.set(post, found);
  return found;
}

// ---- Deciding ----

/** How a job post compares to what you look for. Other posts are left alone. */
const fit = (p: PostFacts, s: Settings, part: Part) =>
  s.useFit && isHiring(p) ? compare(p, { years: s.myYears, places: s.myPlaces, remote: s.myRemote, skills: s.mySkills }, part) : undefined;
/** What you asked about and a job post does not say. */
export const notStated = (p: PostFacts, s: Settings): Part[] => PARTS.filter((part) => fit(p, s, part) === 'unsaid');

/** Ages are rounded down, so "1d" is not within the past 24 hours, but "23h" is. */
export const isTooOld = (p: PostFacts, s: Settings) => s.maxAgeMinutes !== null && p.ageMinutes !== undefined && p.ageMinutes >= s.maxAgeMinutes;

/** Each reason to hide a post, with what to say when it hides too much. A count or age we could not read is not held against a post. */
const RULES: { tip: string; hides: (p: PostFacts, s: Settings) => boolean }[] = [
  { tip: 'Try showing posts by recruiters too.', hides: (p, s) => s.recruiters === 'hide' && byRecruiter(p) },
  { tip: 'Try showing posts by everyone, not only recruiters.', hides: (p, s) => s.recruiters === 'only' && !byRecruiter(p) },
  { tip: 'Try turning off Show only hiring posts.', hides: (p, s) => s.onlyHiring && !isHiring(p) },
  { tip: 'Try other years of experience.', hides: (p, s) => fit(p, s, 'years') === 'other' },
  { tip: 'Try more places, or allow remote jobs.', hides: (p, s) => fit(p, s, 'place') === 'other' },
  { tip: 'Try adding more of your skills.', hides: (p, s) => fit(p, s, 'skills') === 'other' },
  { tip: 'Try turning off Hide network activity.', hides: (p, s) => s.hideActivity && p.isActivity },
  { tip: 'Try allowing older posts, or sort by Recent on your feed or Latest in search.', hides: isTooOld },
  { tip: 'Try fewer words to hide in posts.', hides: (p, s) => s.useWords && hasAny(p.text, s.wordsHide) },
  { tip: 'Try more words to look for in posts.', hides: (p, s) => s.useWords && wordList(s.wordsOnly).length > 0 && !hasAny(p.text, s.wordsOnly) },
  { tip: 'Try allowing fewer reactions.', hides: (p, s) => s.minReactions !== null && p.reactions !== undefined && p.reactions < s.minReactions },
  { tip: 'Try fewer words to hide in headlines.', hides: (p, s) => s.useHeadline && headlines(p).some((h) => hasAny(h, s.headlineHide)) },
  {
    tip: 'Try more words to look for in headlines.',
    hides: (p, s) => s.useHeadline && wordList(s.headlineOnly).length > 0 && !headlines(p).some((h) => hasAny(h, s.headlineOnly)),
  },
  { tip: 'Try turning on more post types.', hides: (p, s) => p.types.length > 0 && !p.types.some((t) => s.types[t]) },
];

/** The one place that decides. The same facts and settings always give the same answer. */
export function shouldShow(post: PostFacts, s: Settings): boolean {
  if (post.isAd || post.isSuggestion) return !s.hideAds;
  return !RULES.some((rule) => rule.hides(post, s));
}

/** The one filter that, on its own, hides the most of these posts. */
export function suggestChange(posts: PostFacts[], s: Settings, otherwise = 'Try turning off a filter.'): string {
  let best = 0;
  let tip = otherwise;
  for (const rule of RULES) {
    // Posts that only this rule hides come back if it goes, so they count far more than those others hide too.
    let score = 0;
    for (const post of posts) {
      if (post.isAd || post.isSuggestion || !rule.hides(post, s)) continue;
      score += RULES.some((other) => other !== rule && other.hides(post, s)) ? 0.01 : 1;
    }
    if (score > best) [best, tip] = [score, rule.tip];
  }
  return tip;
}

// ---- What the panel asks the open LinkedIn page for ----

export const COUNT_REQUEST = 'linkedin-cockpit:count';
/** Sent by the message over the feed, to open the panel. */
export const OPEN_REQUEST = 'linkedin-cockpit:open';
export interface LiveCount {
  /** Whether the page you are on is filtered */
  feed: boolean;
  shown: number;
  total: number;
  warning?: string;
  openings: (Opening & { checked: boolean })[];
  /** Posts that offer a job but do not name the employer, or say nothing else */
  vague: number;
  /** Whether more posts are on their way */
  waiting: boolean;
}
/** What you press in the panel, for the page to do. It answers with a new count. */
export type Order = { cockpit: 'more' } | { cockpit: 'show'; id: string } | { cockpit: 'check'; key: string; on: boolean };

// ---- Saving ----

const KEYS = Object.keys(DEFAULTS) as (keyof Settings)[];
export const sameSettings = (a: Settings, b: Settings) => JSON.stringify(KEYS.map((k) => a[k])) === JSON.stringify(KEYS.map((k) => b[k]));

export function toSettings(stored: unknown): Settings {
  const saved = (stored && typeof stored === 'object' ? stored : {}) as Partial<Settings> & { hideRecruiters?: boolean; onlyRecruiters?: boolean; useReactions?: boolean; maxAgeHours?: number | null };
  const known = Object.fromEntries(KEYS.filter((k) => saved[k] !== undefined).map((k) => [k, saved[k]])) as Partial<Settings>;
  // Before version 0.3 there were two switches for recruiters, and one to turn off the number of reactions.
  const recruiters = RECRUITER_CHOICES.find((c) => c === saved.recruiters) ?? (saved.onlyRecruiters ? 'only' : saved.hideRecruiters ? 'hide' : 'all');
  const minReactions = saved.useReactions === false ? null : saved.minReactions ?? null;
  const maxAgeMinutes = saved.maxAgeMinutes !== undefined ? saved.maxAgeMinutes : saved.maxAgeHours ? saved.maxAgeHours * 60 : null;
  // Only the types that still exist, and never none, or nothing would show.
  const types = Object.fromEntries(TYPE_KEYS.map((k) => [k, saved.types?.[k] ?? true])) as Settings['types'];
  return { ...DEFAULTS, ...known, recruiters, minReactions, maxAgeMinutes, types: TYPE_KEYS.some((k) => types[k]) ? types : DEFAULTS.types };
}

export const loadSettings = async () => toSettings((await browser.storage.local.get('settings')).settings);
export const saveSettings = (settings: Settings) => browser.storage.local.set({ settings });

type Changes = Record<string, { newValue?: unknown }>;

/** Goes up when posts are used for something new, so you are asked again. 2: also for the list of openings. */
const AGREEMENT = 2;
/** Whether you agreed to let the extension read your feed. Until then it reads nothing. The Android app does not ask. */
export const hasAgreed = async () => !!import.meta.env.PHONE || (await browser.storage.local.get('agreed')).agreed === AGREEMENT;
export const agree = () => browser.storage.local.set({ agreed: AGREEMENT });
export function onAgreed(cb: () => void) {
  const listener = (changes: Changes, area: string) => {
    if (area !== 'local' || changes.agreed?.newValue !== AGREEMENT) return;
    browser.storage.onChanged.removeListener(listener);
    cb();
  };
  browser.storage.onChanged.addListener(listener);
}

/** Calls back when the settings change, in any part of the extension. */
export function onSettings(cb: (settings: Settings) => void) {
  const listener = (changes: Changes, area: string) => {
    if (area === 'local' && changes.settings) cb(toSettings(changes.settings.newValue));
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
