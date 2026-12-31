import './style.css';
import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { cardId, countParts, findCards, findFeed, findMore, findScroller, isFilteredPath, isJobSearch, isNewestFirst, isSearchPath, readCard, readMe, type ReadPost } from '../../lib/linkedin-adapter';
import { listOpenings } from '../../lib/openings';
import { createPacer, roomFor } from '../../lib/pacer';
import {
  COUNT_REQUEST, DEFAULTS, hasAgreed, isTooOld, loadSettings, notStated, onAgreed, onSettings, OPEN_REQUEST, sameSettings, shouldShow, suggestChange, type LiveCount, type Order,
} from '../../lib/settings';
import { createNotice, type Notice } from './notice';

const HIDDEN = 'data-linkedin-cockpit-hidden';
const NOTE = 'data-linkedin-cockpit-note';
const WAIT = 'data-linkedin-cockpit-wait';
const PAUSED = 'data-linkedin-cockpit-paused';
const PHONE = 'data-linkedin-cockpit-phone';
const MAX_HIDDEN_ALONE = 25;
// Gathers quick changes, so the feed changes once and not letter by letter.
const APPLY_DELAY_MS = 150;
// This many hidden posts in a row count as searching, until no new post has come for a while.
const SEARCH_AFTER = 5;
const SEARCH_QUIET_MS = 4_000;
// After this many posts with none that fit, say which filter is in the way, so the feed is never just empty.
const EMPTY_AFTER = 5;
// Newest first is only roughly so: a post of 59 minutes can come after one of an hour. This many in a row settle it.
const TOO_OLD = 8;
const HEALTH_CHECK_MS = 5_000;
// LinkedIn usually answers within 3 seconds. After this long, say so.
const MORE_STUCK_MS = 10_000;
// Enough posts to tell that a detail is missing for good, and not just now and then.
const ENOUGH = 10;
const WARN_NO_POSTS = "Can't find posts on this page, so nothing is being filtered. LinkedIn may have changed its layout.";
const WARN_NO_RESULTS = 'No posts found on this page. If you do see some, LinkedIn may have changed its layout, and nothing is being filtered.';
const missing = (what: string) => `Can't read ${what} from LinkedIn right now, so that filter does nothing. LinkedIn may have changed something.`;

export default defineContentScript({
  matches: ['https://www.linkedin.com/*'],
  runAt: 'document_start',
  async main(ctx) {
    // Before the page has any posts. Finding out whether you agreed takes a few milliseconds.
    document.documentElement?.setAttribute(WAIT, '');
    if (!(await hasAgreed())) {
      document.documentElement.removeAttribute(WAIT);
      await new Promise<void>((agreed) => onAgreed(agreed));
    }
    if (ctx.isInvalid) return;

    let chosen = DEFAULTS;
    let settings = DEFAULTS; // what you chose, as it applies to this page
    let ready = false;
    let me: string | undefined;
    let warning: string | undefined; // shown in the panel
    // What each post said when it was first complete. Kept, so a post does not vanish while you read because its likes change.
    const read = new Map<string, ReadPost>();
    const parts = new Map<string, number>();
    // Whether each post met since the settings last changed shows, in the order they came.
    const met = new Map<string, boolean>();
    let tab: string | undefined; // For you or Network. Each has its own posts
    let shown = 0;
    let missed = 0; // hidden posts since the last one that fit
    let lastNew = 0;
    // Only where LinkedIn has a "Load more" button.
    const room = roomFor((performance as { memory?: { jsHeapSizeLimit: number } }).memory?.jsHeapSizeLimit);
    let full = false;
    let searching = false;
    let done = false; // a search newest first has reached posts that are too old
    let askedAt = 0; // you asked for more, and no post has come since
    const checked = new Set<string>(); // openings you are done with, for as long as this page is open
    let tip: { size: number; text: string } | undefined;
    const pacer = createPacer(MAX_HIDDEN_ALONE);

    /** Jobs are mostly shared by people who work there, so in a search for them "only recruiters" would hide nearly all. */
    const forPage = (s: typeof DEFAULTS) => (isJobSearch(location) && s.recruiters === 'only' ? { ...s, recruiters: 'all' as const } : s);
    const onFeed = () => isFilteredPath(location.pathname);
    const currentTip = () => {
      if (tip?.size !== met.size) {
        const posts = [...met.keys()].flatMap((id) => read.get(id) ?? []);
        // Older posts are no help in finding what is in the way of the new ones.
        tip = { size: met.size, text: suggestChange(done ? posts.filter((p) => !isTooOld(p, settings)) : posts, settings, done ? '' : undefined) };
      }
      return tip.text;
    };
    const currentNotice = (): Notice | null => {
      if (!ready || !onFeed()) return null;
      if (full) return { kind: 'full', found: shown, checked: met.size };
      if (done) return { kind: 'done', found: shown, tip: currentTip() };
      if (pacer.paused()) return { kind: 'paused', found: shown, checked: met.size, tip: currentTip() };
      const end = findFeed(document)?.getBoundingClientRect().bottom ?? Infinity;
      if (askedAt && Date.now() - askedAt > MORE_STUCK_MS && end <= innerHeight * 2) return { kind: 'stuck' };
      // Once it shows, it stays until posts stop coming or fill the screen, and does not blink at each post that fits.
      const coming = Date.now() - Math.max(lastNew, askedAt) < (askedAt ? MORE_STUCK_MS : SEARCH_QUIET_MS);
      searching = coming && (askedAt > 0 || missed >= SEARCH_AFTER || (searching && end <= innerHeight * 2));
      if (searching) return { kind: 'searching', found: shown, checked: met.size };
      // With a "Load more" button no other post comes by itself, so even a few hidden ones leave the feed empty.
      const enough = findMore(document) && Date.now() - lastNew > 1_000 ? 1 : EMPTY_AFTER;
      return !shown && met.size >= enough ? { kind: 'empty', checked: met.size, tip: currentTip() } : null;
    };

    /** Counts from nothing, and searches again if the search was paused. */
    const startOver = () => {
      met.clear();
      shown = missed = askedAt = 0;
      searching = done = false;
      tip = undefined;
      pacer.reset();
    };

    const scan = () => {
      const page = document.documentElement;
      // In the Android app this can run before the page has its first element. The observer calls it again.
      if (!page) return;
      if (import.meta.env.PHONE && !page.hasAttribute(PHONE)) page.setAttribute(PHONE, '');
      if (page.hasAttribute(WAIT) === ready) page.toggleAttribute(WAIT, !ready);
      if (!ready || !onFeed()) return;
      settings = forPage(chosen);
      me = readMe(document) ?? me;
      const now = findFeed(document)?.dataset.testid;
      if (now && now !== tab) {
        if (tab) startOver();
        tab = now;
      }
      const cards = findCards(document);
      // Another search, or a feed that started afresh without a new page. A list that only grew keeps its posts.
      if (met.size && cards.length && !cards.some((card) => met.has(cardId(card)))) startOver();
      // In a wide window LinkedIn loads more results when the last one comes near, so that one keeps a place, too small to see.
      const end = isSearchPath(location.pathname) && !findMore(document) ? cards.at(-1) : undefined;
      for (const card of cards) {
        const id = cardId(card);
        let post = read.get(id);
        if (!post) {
          post = readCard(card);
          if (post.complete) read.set(id, post);
          parts.set(id, countParts(card));
        } else if (post.types.every((t) => t === 'text' || t === 'link') && countParts(card) !== parts.get(id)) {
          // Its picture or document came later than its words. Only what is attached is read again, not the changing counts.
          const { reactions, ageMinutes } = post;
          post = { ...readCard(card), reactions, ageMinutes };
          read.set(id, post);
          parts.set(id, countParts(card));
        }
        const fits = (!!me && post.author === me) || shouldShow(post, settings);
        const place = fits ? null : pacer.place(id);
        const how = !place || !end ? place : card === end && !pacer.paused() ? 'end' : 'gone';
        if (card.getAttribute(HIDDEN) !== how) {
          if (how) card.setAttribute(HIDDEN, how);
          else card.removeAttribute(HIDDEN);
        }
        // Drawn by style.css, as anything added inside LinkedIn's own posts could break them.
        const unsaid = fits ? notStated(post, settings) : [];
        const note = unsaid.length ? `Not stated: ${unsaid.join(', ')}` : null;
        if (card.getAttribute(NOTE) !== note) {
          if (note) card.setAttribute(NOTE, note);
          else card.removeAttribute(NOTE);
        }
        const before = met.get(id);
        if (before === undefined) {
          missed = fits ? 0 : missed + 1;
          lastNew = Date.now();
          askedAt = 0;
        }
        if (before !== fits) {
          shown += Number(fits) - Number(before ?? false);
          met.set(id, fits);
        }
      }
      if (!done && !pacer.paused() && isNewestFirst(location) && cards.length >= TOO_OLD
        && cards.slice(-TOO_OLD).every((card) => { const post = read.get(cardId(card)); return !!post && isTooOld(post, settings); })) {
        done = true;
        tip = undefined;
        pacer.pause();
        end?.setAttribute(HIDDEN, 'gone');
      }
      if (page.hasAttribute(PAUSED) !== pacer.paused()) page.toggleAttribute(PAUSED, pacer.paused());
      // Space between two posts you can see is only a hole to scroll past.
      if (pacer.paused()) {
        // With a "Load more" button nothing loads by itself, so no space is needed at all.
        const last = findMore(document) ? cards.length : cards.findLastIndex((card) => !card.hasAttribute(HIDDEN));
        for (const card of cards.slice(0, Math.max(last, 0))) {
          if (card.getAttribute(HIDDEN) !== 'space') continue;
          pacer.close(cardId(card));
          card.setAttribute(HIDDEN, 'gone');
        }
      }
      notice.show(currentNotice());
    };

    /** Decides again about every post, while the post you are reading stays where it is. */
    const again = () => {
      const scroller = findScroller(document);
      const top = scroller.getBoundingClientRect().top;
      const visible = (card: Element) => card.getAttribute(HIDDEN) === null;
      const before = findCards(document).filter(visible).map((card) => ({ card, box: card.getBoundingClientRect() }))
        .filter(({ box }) => box.height > 0 && box.bottom > top + 1 && box.top < innerHeight);
      const reading = scroller.scrollTop > 0;
      startOver();
      scan();
      if (!reading) return;
      const kept = before.find(({ card }) => card.isConnected && visible(card));
      if (kept) scroller.scrollTop += kept.card.getBoundingClientRect().top - kept.box.top;
      // Nothing is left of what you were reading. The first posts that fit are at the top.
      else if (before.length) scroller.scrollTop = 0;
    };
    /** LinkedIn's page runs out of memory with more posts than this. */
    const isFull = () => ready && onFeed() && !!findMore(document) && findCards(document).length >= room && findMore(document)!.getBoundingClientRect().top <= innerHeight * 2;
    /** Only when you ask: goes on from the last post, or presses LinkedIn's "Load more" once. */
    const checkMore = () => {
      if (!ready || !onFeed()) return;
      again();
      const button = findMore(document);
      if (button && findCards(document).length >= room) full = true;
      else {
        askedAt = Date.now();
        if (button) button.click();
        else findCards(document).findLast((card) => card.getAttribute(HIDDEN) !== 'gone')?.scrollIntoView({ block: 'end' });
      }
      notice.show(currentNotice());
    };
    // The Android app has its own button for the filters, right below the message.
    const notice = createNotice(checkMore, import.meta.env.PHONE ? undefined : () => void browser.runtime.sendMessage(OPEN_REQUEST));

    const observer = new MutationObserver(scan);
    observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['componentkey'] });
    scan();
    for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const)
      ctx.addEventListener(document, type, () => pacer.active(), { passive: true, capture: true });
    // The message comes and goes with time, and LinkedIn can change the address without changing the page.
    ctx.setInterval(() => { if (document.hidden) return; full = isFull(); notice.show(currentNotice()); }, 1_000);

    // Say so when filtering stops working, instead of just showing everything.
    let badChecks = 0;
    ctx.setInterval(() => {
      if (!ready || document.hidden) return;
      const posts = [...read.values()].filter((p) => !p.isAd && !p.isSuggestion).slice(-30);
      const people = posts.filter((p) => p.author?.startsWith('/in/'));
      const lacks = (some: ReadPost[], key: keyof ReadPost) => some.length >= ENOUGH && some.filter((p) => p[key] === undefined).length > some.length * 0.8;
      const problem = !onFeed() ? undefined
        : !findCards(document).length ? (isSearchPath(location.pathname) ? WARN_NO_RESULTS : WARN_NO_POSTS)
        : (settings.recruiters !== 'all' || settings.useHeadline) && lacks(people, 'headline') ? missing('headlines')
        : settings.minReactions !== null && lacks(posts, 'reactions') ? missing('reactions')
        : settings.maxAgeMinutes !== null && lacks(posts, 'ageMinutes') ? missing('how old posts are')
        : undefined;
      badChecks = problem ? badChecks + 1 : 0;
      // Two checks in a row, so a slow page load does not raise a warning.
      if (!problem || badChecks >= 2) warning = problem;
    }, HEALTH_CHECK_MS);

    /** What you press in the panel. */
    const obey = (order: Order) => {
      if (order.cockpit === 'more') checkMore();
      if (order.cockpit === 'check') order.on ? checked.add(order.key) : checked.delete(order.key);
      if (order.cockpit !== 'show') return;
      const card = findCards(document).find((c) => cardId(c) === order.id);
      if (!card) return;
      const scroller = findScroller(document);
      // A little below the top, clear of LinkedIn's own bars.
      scroller.scrollTop += card.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 72;
    };

    browser.runtime.onMessage.addListener((message: unknown, _sender: unknown, respond: (count: LiveCount) => void) => {
      const order = message && typeof message === 'object' && 'cockpit' in message ? (message as Order) : undefined;
      if (order && ready && onFeed()) obey(order);
      if (message !== COUNT_REQUEST && !order) return;
      const posts = [...met.keys()].flatMap((id): [string, ReadPost][] => { const post = read.get(id); return post ? [[id, post]] : []; });
      const list = ready && onFeed() ? listOpenings(posts, settings) : { openings: [], vague: 0 };
      respond({ feed: onFeed() && (!!findFeed(document) || !!warning), warning, shown, total: met.size, openings: list.openings.map((o) => ({ ...o, checked: checked.has(o.key) })), vague: list.vague, waiting: searching });
    });

    let timer: number | undefined;
    const stop = onSettings((changed) => {
      clearTimeout(timer);
      timer = ctx.setTimeout(() => {
        if (sameSettings(changed, chosen)) return;
        chosen = changed;
        if (ready) again();
      }, ready ? APPLY_DELAY_MS : 0);
    });
    // Updating the extension cuts it off from open pages. Leave LinkedIn as it was found.
    ctx.onInvalidated(() => {
      observer.disconnect();
      notice.remove();
      for (const name of [WAIT, PAUSED]) document.documentElement.removeAttribute(name);
      for (const name of [HIDDEN, NOTE]) for (const el of document.querySelectorAll(`[${name}]`)) el.removeAttribute(name);
      try { stop(); } catch { /* the extension is already gone */ }
    });

    try {
      chosen = await loadSettings();
      settings = forPage(chosen);
    } finally {
      ready = true;
      scan();
    }
  },
});
