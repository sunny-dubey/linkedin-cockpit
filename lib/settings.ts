import { browser } from 'wxt/browser';
import { offersJob } from './hiring';

// ---- What we know about a post ----

export const TYPE_KEYS = ['text', 'image', 'video', 'document', 'link', 'article', 'job', 'event', 'poll', 'repost'] as const;
export type PostType = (typeof TYPE_KEYS)[number];
export const TYPE_NAMES: Record<PostType, string> = {
  text: 'Text only', image: 'Images', video: 'Videos', document: 'Documents', link: 'Links',
  article: 'Articles', job: 'Jobs', event: 'Events', poll: 'Polls', repost: 'Reposts',
};

export const WHO_KEYS = ['first', 'following', 'second', 'third', 'page'] as const;
export type Who = (typeof WHO_KEYS)[number];
export const WHO_NAMES: Record<Who, string> = {
  first: 'Connections', following: 'Following', second: '2nd degree', third: '3rd degree and beyond', page: 'Company pages',
};

/** undefined means LinkedIn did not show it, or we could not read it. */
export interface PostFacts {
  isAd: boolean;
  /** Not a post: people to follow, and the like. */
  isSuggestion: boolean;
  /** In your feed only because of someone else, such as "Asha likes this". */
  isActivity: boolean;
  headline?: string;
  who?: Who;
  text: string;
  types: PostType[];
  /** Whether a LinkedIn job is attached, also to the post it reposts. */
  hasJob?: boolean;
  reactions?: number;
  comments?: number;
  ageHours?: number;
}

// ---- Settings ----

/** null means "no limit" */
export interface Settings {
  hideAds: boolean;
  hideSuggestions: boolean;
  hideActivity: boolean;
  hideRecruiters: boolean;
  /** The panel never turns this on together with hideRecruiters, or nothing would show. */
  onlyRecruiters: boolean;
  onlyHiring: boolean;
  /** A filter that is off keeps its words or numbers but hides nothing. */
  useHeadline: boolean;
  headlineHide: string;
  headlineOnly: string;
  useWords: boolean;
  wordsHide: string;
  wordsOnly: string;
  types: Record<PostType, boolean>;
  who: Record<Who, boolean>;
  useReactions: boolean;
  minReactions: number | null;
  maxReactions: number | null;
  useComments: boolean;
  minComments: number | null;
  maxComments: number | null;
  maxAgeHours: number | null;
}

const allOn = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, true])) as Record<K, boolean>;

export const DEFAULTS: Settings = {
  hideAds: true, hideSuggestions: true, hideActivity: false, hideRecruiters: false, onlyRecruiters: false, onlyHiring: false,
  useHeadline: false, headlineHide: '', headlineOnly: '',
  useWords: false, wordsHide: '', wordsOnly: '',
  types: allOn(TYPE_KEYS), who: allOn(WHO_KEYS),
  useReactions: false, minReactions: null, maxReactions: null,
  useComments: false, minComments: null, maxComments: null,
  maxAgeHours: null,
};

/** Everything shows again, except ads and suggestions. Your words and numbers are kept for the next time you turn their filter on. */
export const resetFilters = (s: Settings): Settings => ({
  ...DEFAULTS,
  headlineHide: s.headlineHide, headlineOnly: s.headlineOnly, wordsHide: s.wordsHide, wordsOnly: s.wordsOnly,
  minReactions: s.minReactions, maxReactions: s.maxReactions, minComments: s.minComments, maxComments: s.maxComments,
});

export const FILTERS = ['Reactions', 'Comments'] as const;
export type Filter = (typeof FILTERS)[number];

// ---- Words ----

/** Splits "recruiter, talent acquisition" into its parts. */
export const wordList = (text: string) => text.split(/[,\n]/).map((w) => w.trim()).filter(Boolean);

/** Bold or wide letters from other alphabets, common in headlines, become plain ones. So do curly quotes. */
const plain = (text: string) => text.normalize('NFKC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

const matchers = new Map<string, RegExp | null>();
/** Finds any of the words, whole and in any case, also as a plural. "recruit*" finds every word that starts that way. */
function matcher(words: string): RegExp | null {
  const known = matchers.get(words);
  if (known !== undefined) return known;
  const parts = wordList(plain(words)).map((word) => {
    const open = word.endsWith('*');
    const body = word.replace(/\*+$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    return body && body + (open ? '' : 's?(?![\\p{L}\\p{M}\\p{N}])');
  }).filter(Boolean);
  const found = parts.length ? new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${parts.join('|')})`, 'iu') : null;
  if (matchers.size > 50) matchers.clear();
  matchers.set(words, found);
  return found;
}
export const hasAny = (text: string, words: string) => matcher(words)?.test(plain(text)) ?? false;

const RECRUITER_WORDS = 'recruiter, recruiting, recruitment, talent acquisition, talent partner, talent sourcer, talent scout, talent specialist, talent advisor, talent lead, talent consultant, head of talent, tech hiring, technical hiring, IT hiring, leadership hiring, product hiring for, technical sourcer, sourcing specialist, headhunter, head hunter, staffing, human resource, people partner, HRBP';
/** "Talent at Acme" or "Talent | Acme": the job itself, unlike "Talent for design". */
const TALENT_JOB = /(?:^|[|•·,&–-])\s*talent\s*(?:at\s|[@|•·,&–-]|$)/i;
/** Whether a headline is a recruiter's. "HR" and "TA" count only in capitals, as "hr" is also short for hour. */
export function isRecruiter(headline: string) {
  const text = plain(headline);
  return hasAny(text, RECRUITER_WORDS) || TALENT_JOB.test(text) || /(?<![\p{L}\p{N}])(HR|TA)(?![\p{L}\p{N}])/u.test(text);
}

const hiring = new WeakMap<PostFacts, boolean>();
/** Whether a post offers a job, whoever wrote it. Remembered, as this is asked again on every change of the page. */
export function isHiring(post: PostFacts): boolean {
  const known = hiring.get(post);
  if (known !== undefined) return known;
  const found = !!post.hasJob || post.types.includes('job') || offersJob(plain(post.text), !!post.headline && isRecruiter(post.headline));
  hiring.set(post, found);
  return found;
}

// ---- Deciding ----

/** A count or age we could not read passes: a post is only hidden for something we know about it. */
function within(n: number | undefined, min: number | null, max: number | null) {
  if (n === undefined) return true;
  // "500 to 100" means the same as "100 to 500". Otherwise nothing would show, also while you are still typing.
  if (min !== null && max !== null && min > max) [min, max] = [max, min];
  return (min === null || n >= min) && (max === null || n <= max);
}

/** Each reason to hide a post, with what to say when it hides too much. */
const RULES: { tip: string; hides: (p: PostFacts, s: Settings) => boolean }[] = [
  { tip: 'Try turning off Hide recruiters.', hides: (p, s) => s.hideRecruiters && !!p.headline && isRecruiter(p.headline) },
  { tip: 'Try turning off Show only recruiters.', hides: (p, s) => s.onlyRecruiters && !isRecruiter(p.headline ?? '') },
  { tip: 'Try turning off Show only hiring posts.', hides: (p, s) => s.onlyHiring && !isHiring(p) },
  { tip: 'Try fewer words to hide in headlines.', hides: (p, s) => s.useHeadline && !!p.headline && hasAny(p.headline, s.headlineHide) },
  {
    tip: 'Try more words to look for in headlines.',
    hides: (p, s) => s.useHeadline && wordList(s.headlineOnly).length > 0 && !hasAny(p.headline ?? '', s.headlineOnly),
  },
  { tip: 'Try fewer words to hide in posts.', hides: (p, s) => s.useWords && hasAny(p.text, s.wordsHide) },
  { tip: 'Try more words to look for in posts.', hides: (p, s) => s.useWords && wordList(s.wordsOnly).length > 0 && !hasAny(p.text, s.wordsOnly) },
  { tip: 'Try turning on more post types.', hides: (p, s) => p.types.length > 0 && !p.types.some((t) => s.types[t]) },
  { tip: 'Try showing posts from more people.', hides: (p, s) => !!p.who && !s.who[p.who] },
  { tip: 'Try turning off Hide network activity.', hides: (p, s) => s.hideActivity && p.isActivity },
  { tip: 'Try a wider range of reactions.', hides: (p, s) => s.useReactions && !within(p.reactions, s.minReactions, s.maxReactions) },
  { tip: 'Try a wider range of comments.', hides: (p, s) => s.useComments && !within(p.comments, s.minComments, s.maxComments) },
  { tip: 'Try allowing older posts.', hides: (p, s) => !within(p.ageHours, null, s.maxAgeHours) },
];

/** The one place that decides. The same facts and settings always give the same answer. */
export function shouldShow(post: PostFacts, s: Settings): boolean {
  if (post.isAd) return !s.hideAds;
  if (post.isSuggestion) return !s.hideSuggestions;
  return !RULES.some((rule) => rule.hides(post, s));
}

/** The one filter that, on its own, hides the most of these posts. */
export function suggestChange(posts: PostFacts[], s: Settings): string {
  let best = 0;
  let tip = 'Try turning off a filter.';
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

// ---- Numbers ----

/** Reads "5000", "5,000", "5k" or "1.2m". Empty means no limit; undefined means not a number. */
export function parseCount(text: string): number | null | undefined {
  const clean = text.replace(/[\s,]/g, '').toLowerCase();
  if (!clean) return null;
  const match = clean.match(/^(\d+(?:\.\d+)?|\.\d+)([km]?)$/);
  if (!match) return undefined;
  return Math.round(Number(match[1]) * (match[2] === 'm' ? 1e6 : match[2] === 'k' ? 1e3 : 1));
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
  /** Whether each of the newest posts shows, oldest first */
  posts: boolean[];
}

// ---- Saving ----

const KEYS = Object.keys(DEFAULTS) as (keyof Settings)[];
export const sameSettings = (a: Settings, b: Settings) => JSON.stringify(KEYS.map((k) => a[k])) === JSON.stringify(KEYS.map((k) => b[k]));

export function toSettings(stored: unknown): Settings {
  const saved = (stored ?? {}) as Partial<Settings>;
  const known = Object.fromEntries(KEYS.filter((k) => saved[k] !== undefined).map((k) => [k, saved[k]]));
  // Types added in a later version start out on.
  return { ...DEFAULTS, ...known, types: { ...DEFAULTS.types, ...saved.types }, who: { ...DEFAULTS.who, ...saved.who } };
}

export const loadSettings = async () => toSettings((await browser.storage.local.get('settings')).settings);
export const saveSettings = (settings: Settings) => browser.storage.local.set({ settings });

type Changes = Record<string, { newValue?: unknown }>;

/** Whether you agreed to let the extension read your feed. Until then it reads nothing. The Android app does not ask. */
export const hasAgreed = async () => !!import.meta.env.PHONE || (await browser.storage.local.get('agreed')).agreed === true;
export const agree = () => browser.storage.local.set({ agreed: true });
export function onAgreed(cb: () => void) {
  const listener = (changes: Changes, area: string) => {
    if (area !== 'local' || changes.agreed?.newValue !== true) return;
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
