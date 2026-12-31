/**
 * Everything that depends on how LinkedIn builds its page lives in this file.
 * If LinkedIn changes and filtering stops working, this is the place to fix.
 *
 * Seen on linkedin.com in December 2026: the feed is a list whose rows are drawn by the server. Class names are
 * random, so posts are found by `componentkey`, icon names and link addresses. A post's lines always come in this order:
 *   why it is here ("Asha likes this") · name · "• 2nd" · headline · "5h •" or "Promoted" · the text
 */
import type { PostFacts, PostType } from './settings';

/** The For you tab, the Network tab and the results of a search for posts. style.css names them too. */
const FEED = ':is([data-testid="mainFeed"], [data-testid="NetworkFeedListCollection"], [data-testid="lazy-column"])';
export const CARD = `${FEED} [role="listitem"][componentkey^="update-card-focus"]`;
const COMMENTS = '[data-testid*="commentList"]';
const TEXT = '[data-testid="expandable-text-box"]';
const COMMENT_ICON = 'svg[id^="comment-"]';
// The buttons that are left when an author turns comments off.
const REPOST_ICON = 'svg[id^="arrows-swap-"]';
const AUTHOR = /^\/(in|company|school|showcase)\//;
// Said at the start of a line under the name. Ads also carry signs that do not depend on the language, checked below.
const PROMOTED = /^(promoted|sponsored|anzeige|gesponsert|promocionado|patrocinado|promovido|sponsorisé|post sponsorisé|sponsorizzato|post sponsorizzato|gepromoot|प्रमोट)/i;
const AD_SIGNS = 'img[src*="/ads-"], a[href*="li_fat_id="]';

export const isFeedPath = (path: string) => /^\/feed\/?($|(?!update|hashtag)[\w-]+\/?$)/.test(path);
/** The results of a search for posts. They are drawn like the feed. */
export const isSearchPath = (path: string) => /^\/search\/results\/content\/?$/.test(path);
/** Whether these results are sorted by Latest. */
export const isNewestFirst = (url: { pathname: string; search: string }) => isSearchPath(url.pathname) && !!new URLSearchParams(url.search).get('sortBy')?.includes('date_posted');
/** Whether these are only posts with a LinkedIn job attached. */
export const isJobSearch = (url: { pathname: string; search: string }) => isSearchPath(url.pathname) && !!new URLSearchParams(url.search).get('contentType')?.includes('jobs');
export const isFilteredPath = (path: string) => isFeedPath(path) || isSearchPath(path);
export const findFeed = (doc: Document) => doc.querySelector<HTMLElement>(FEED);
export const findCards = (doc: Document) => [...doc.querySelectorAll<HTMLElement>(CARD)];
/** Stays the same for a post for as long as the page is open. */
export const cardId = (card: Element) => card.getAttribute('componentkey') ?? '';
/** In a narrow window LinkedIn does not load more by itself, but ends the feed with a "Load more" button. */
export const findMore = (doc: Document) => doc.querySelector<HTMLElement>(`${FEED} > div:last-child > button:only-child`);
/** LinkedIn scrolls this part of the page, not the page itself. */
export const findScroller = (doc: Document) => doc.querySelector<HTMLElement>('main') ?? doc.documentElement;

const path = (a: Element) => {
  try {
    return new URL(a.getAttribute('href') ?? '', 'https://www.linkedin.com');
  } catch {
    return null;
  }
};
const clean = (text: string | null | undefined) => (text ?? '').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim();
const authorOf = (el: Element) => {
  const link = el.closest('a[href]');
  const at = link && path(link)?.pathname;
  return at && AUTHOR.test(at) ? at.toLowerCase().replace(/\/$/, '') : undefined;
};

/** Your own profile, from the box for a new post, so your own posts are never hidden. */
export const readMe = (doc: Document) => {
  const link = doc.querySelector('#shareboxProfilePictureComponentRef a[href*="/in/"], [componentkey="feedIdentityModuleComponentRef"] a[href*="/in/"]');
  return link ? authorOf(link) : undefined;
};

/** "1,247" or "1.247" or "1.2K" as a number. No digits means none, as LinkedIn leaves out a zero. */
export function readCount(text: string): number {
  const match = clean(text).match(/(\d[\d.,\s]*)\s*([KkMm])?/);
  if (!match) return 0;
  const digits = match[1]!.replace(/[\s.,]+$/, '').replace(/\s/g, '');
  if (match[2]) return Math.round(Number(digits.replace(',', '.')) * (/k/i.test(match[2]) ? 1e3 : 1e6));
  return Number(digits.replace(/[.,]/g, ''));
}

const MINUTES: Record<string, number> = { s: 0, m: 1, h: 60, d: 1440, w: 10_080, mo: 43_800, y: 525_600, yr: 525_600 };
/** "5h •" in minutes, also in "with Asha Rao • 5h •" when others are tagged. A headline such as "3D Artist" is not an age. */
export function readAge(line: string): number | undefined {
  if (/^(?:just )?now\s*[•·]$/i.test(line)) return 0;
  const match = line.match(/^(\d+)\s?(mo|yr|[smhdwy])\s*(?:$|[•·])/) ?? line.match(/^with .+ [•·] (\d+)\s?(mo|yr|[smhdwy])\s*[•·]/);
  return match ? Number(match[1]) * MINUTES[match[2]!]! : undefined;
}

const follows = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const isOutside = (a: Element) => {
  const to = path(a);
  return !!to && /^https?:$/.test(to.protocol) && (!/(^|\.)linkedin\.com$/.test(to.hostname) || to.pathname.startsWith('/safety/go'));
};

/** The words of the post inside a repost, which link to it. */
const findOriginal = (card: Element, after: Element) =>
  [...card.querySelectorAll('a[href*="/feed/update/"]')].find((a) => follows(after, a) && !a.closest(COMMENTS) && a.querySelector(`p, ${TEXT}`));

/** What is in a post, looking only below its author and above its comments. */
function readTypes(card: Element, after: Element): PostType[] {
  const all = (selector: string) => [...card.querySelectorAll(selector)].filter((el) => follows(after, el) && !el.closest(COMMENTS));
  const outsideText = all('a[href]').filter((a) => !a.closest(TEXT));
  const goes = (part: string) => outsideText.some((a) => path(a)?.pathname.startsWith(part));
  const pictures = all('img[src]').map((img) => ({ img, src: img.getAttribute('src')! }));
  const types: PostType[] = [];
  if (pictures.some(({ src }) => /document-(images|cover)/.test(src))) types.push('document');
  if (all('video, svg[id^="play-fill"]').length || pictures.some(({ src }) => /videocover/.test(src))) types.push('video');
  if (goes('/jobs/')) types.push('job');
  const pages = goes('/events/') || goes('/pulse/') || goes('/newsletters/') || pictures.some(({ src }) => /article-cover|series-logo/.test(src));
  // A link in the words of a post counts only when nothing is attached. Otherwise a video with one would stay when you turn videos off.
  const linked = all('a[href]').filter(isOutside);
  if (pages || linked.some((a) => !a.closest(TEXT))) types.push('link');
  const inCard = (img: Element) => {
    const link = img.closest('a[href]');
    return !!link && isOutside(link);
  };
  if (!types.some((t) => t !== 'link') && pictures.some(({ img, src }) => /\/(feedshare-(shrink|image)|image-(shrink|high))/.test(src) && !inCard(img))) types.push('image');
  if (!types.length && linked.length) return ['link'];
  return types.length ? types : ['text'];
}

const findJob = (card: Element, after: Element) =>
  [...card.querySelectorAll('a[href*="/jobs/"]')].find((a) => follows(after, a) && !a.closest(COMMENTS) && path(a)?.pathname.startsWith('/jobs/'));

/** The number of reactions under a post. undefined when the row of buttons is not there. */
function readBar(card: Element): Pick<PostFacts, 'reactions'> | undefined {
  const buttonWith = (icon: string) => [...card.querySelectorAll(icon)].find((el) => !el.closest(COMMENTS) && el.closest('button'))?.closest('button');
  const button = buttonWith(COMMENT_ICON) ?? buttonWith(REPOST_ICON);
  if (!button) return undefined;
  // The reaction button comes right before, sometimes in a box of its own.
  let el: Element | null = button;
  while (el && el !== card && !el.previousElementSibling) el = el.parentElement;
  const before = el && el !== card ? el.previousElementSibling : null;
  const reaction = before?.matches('button') ? before : before?.querySelector('button');
  return { reactions: reaction ? readCount(reaction.textContent ?? '') : undefined };
}

/** The text of a post without its "… more" button. LinkedIn puts all of the text on the page, also the part you do not see yet. */
function wordsOf(el: Element, lineEnd = ' '): string {
  const copy = el.cloneNode(true) as Element;
  for (const button of copy.querySelectorAll('button')) button.remove();
  // Or the last word of a line and the first of the next would be read as one.
  for (const br of copy.querySelectorAll('br')) br.replaceWith(lineEnd);
  return copy.textContent ?? '';
}

export interface ReadPost extends PostFacts {
  /** The address of the author's profile, such as /in/asha */
  author?: string;
  /** The author's name, as shown */
  name?: string;
  /** How close the author is to you: 1st, 2nd or 3rd+ */
  degree?: string;
  /** The text again, with its line ends. A line such as "Location: Pune" stops there. */
  lines: string;
  /** The attached LinkedIn job */
  jobUrl?: string;
  /** Whether everything has arrived. LinkedIn can draw a post in steps. */
  complete: boolean;
}

type Line = { el: Element; text: string };
const isText = ({ el }: Line) => el.matches(TEXT) || !!el.querySelector(TEXT) || !!el.closest(TEXT);

/** The headline of who wrote the post inside a repost. Its lines come in the same order as those of the post around it. */
function readOriginalHeadline(lines: Line[], after: Element, words: Element): string | undefined {
  const inside = lines.filter((l) => l.text && !isText(l) && follows(after, l.el) && follows(l.el, words));
  const nameAt = inside.findIndex(({ el }) => authorOf(el));
  if (nameAt < 0 || !authorOf(inside[nameAt]!.el)!.startsWith('/in/')) return undefined;
  const under = inside.slice(nameAt + 1);
  const ageAt = under.findIndex((l) => readAge(l.text) !== undefined);
  return under.find((l, i) => (ageAt < 0 || i < ageAt) && !authorOf(l.el))?.text;
}

/** How much is attached to a post. It can come later than the words. */
export const countParts = (card: Element) => card.querySelectorAll('img[src], video, svg[id^="play-fill"], a[href]').length;

export function readCard(card: Element): ReadPost {
  const lines = [...card.querySelectorAll('p')].filter((p) => !p.closest(COMMENTS)).map((el) => ({ el, text: clean(el.textContent) }));
  const bar = readBar(card);
  const nameAt = lines.findIndex(({ el, text }) => text && authorOf(el));
  const text = clean([...card.querySelectorAll(TEXT)].filter((el) => !el.closest(COMMENTS)).map((el) => wordsOf(el)).join(' '));
  const written = [...card.querySelectorAll(TEXT)].filter((el) => !el.closest(COMMENTS)).map((el) => wordsOf(el, '\n')).join('\n').split('\n').map(clean).filter(Boolean).join('\n');
  const nothing = { isAd: !!card.querySelector(AD_SIGNS), isActivity: false, text, lines: written, types: [], complete: !!bar };
  // Without buttons to react it is not a post, such as "Recommended for you".
  if (!bar || nameAt < 0) return { ...nothing, isSuggestion: !bar && lines.length > 0 };

  const author = authorOf(lines[nameAt]!.el)!;
  const why = lines.slice(0, nameAt).map((l) => l.text).filter(Boolean).join(' ');
  // From the name to the text of the post.
  const head = lines.slice(nameAt + 1);
  const end = head.findIndex(isText);
  const under = (end < 0 ? head.slice(0, 5) : head.slice(0, end)).filter((l) => l.text);
  const ageAt = under.findIndex((l) => readAge(l.text) !== undefined);
  // An ad says so where other posts have their age. "Promoted to Staff Engineer" is a headline.
  const promoted = ageAt < 0 && under.some((l) => PROMOTED.test(l.text));
  const degree = under.find(({ el }) => authorOf(el) === author)?.text ?? '';
  const headline = !author.startsWith('/in/') ? undefined
    : under.find((l, i) => l.text !== degree && (ageAt < 0 ? !PROMOTED.test(l.text) : i < ageAt) && !authorOf(l.el))?.text;
  const last = (ageAt >= 0 ? under[ageAt] : under.at(-1))?.el ?? lines[nameAt]!.el;
  const reposted = /\brepost/i.test(why);
  const original = findOriginal(card, last);
  const job = findJob(card, last);
  return {
    ...nothing, ...bar, author, headline, name: lines[nameAt]!.text, degree: degree.match(/\b(?:1st|2nd|3rd\+?)/)?.[0],
    originalHeadline: original && readOriginalHeadline(lines, last, original),
    isSuggestion: false,
    isAd: nothing.isAd || promoted,
    isActivity: !!why && !reposted,
    // Whatever the post inside it has.
    types: reposted || original ? ['repost'] : readTypes(card, last),
    hasJob: !!job,
    jobUrl: job && `https://www.linkedin.com${path(job)!.pathname}`,
    attached: job && !job.closest(TEXT) ? clean([...job.querySelectorAll('p')].map((p) => p.textContent).join(' | ')) || clean(job.textContent) : undefined,
    ageMinutes: ageAt >= 0 ? readAge(under[ageAt]!.text) : undefined,
  };
}
