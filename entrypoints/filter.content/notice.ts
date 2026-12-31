import { findFeed } from '../../lib/linkedin-adapter';

export type Notice =
  | { kind: 'searching'; found: number; checked: number }
  | { kind: 'stuck' }
  | { kind: 'empty'; checked: number; tip: string }
  | { kind: 'done'; found: number; tip: string }
  | { kind: 'full'; found: number; checked: number }
  | { kind: 'paused'; found: number; checked: number; tip: string };

// Colors, sizes and corners measured on linkedin.com, in its light and dark display modes.
const STYLE = `
:host { all: initial; }
.box { --card: #fff; --text: rgb(0 0 0 / 0.9); --quiet: rgb(0 0 0 / 0.6); --line: rgb(140 140 140 / 0.2); --blue: #0a66c2; --on-blue: #fff; --hover: rgb(0 0 0 / 0.08);
  position: fixed; z-index: 9999; left: 50%; bottom: 24px; transform: translateX(-50%); box-sizing: border-box;
  width: max-content; max-width: min(420px, calc(100vw - 24px)); padding: 12px 16px; border: 1px solid var(--line); border-radius: 8px;
  background: var(--card); color: var(--text); box-shadow: 0 4px 12px rgb(0 0 0 / 0.3);
  font: 400 14px/20px -apple-system, system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; font-variant-numeric: tabular-nums; }
.box[data-theme='dark'] { --card: #1b1f23; --text: rgb(255 255 255 / 0.9); --quiet: rgb(255 255 255 / 0.6); --line: rgb(140 140 140 / 0.25); --blue: #71b7fb; --on-blue: rgb(0 0 0 / 0.9); --hover: rgb(255 255 255 / 0.12); }
.box[data-phone] { bottom: 80px; }
.box[data-kind='searching'] { display: flex; align-items: center; gap: 12px; }
.spin { flex: none; width: 16px; height: 16px; box-sizing: border-box; border: 2px solid var(--line); border-top-color: var(--quiet); border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { rotate: 1turn; } }
strong { display: block; font-weight: 600; }
.box[data-kind='searching'] strong { font-weight: 400; }
.tip { color: var(--quiet); }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
button { min-height: 32px; padding: 6px 16px; border: 0; border-radius: 16px; background: none; box-shadow: inset 0 0 0 1px var(--blue); color: var(--blue); font: inherit; font-weight: 600; cursor: pointer; }
button:hover { background: var(--hover); box-shadow: inset 0 0 0 2px var(--blue); }
button.main { background: var(--blue); color: var(--on-blue); }
button.main:hover { background: color-mix(in srgb, var(--blue) 80%, #000); }
button:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }
.box[hidden], [hidden] { display: none; }
@media (prefers-reduced-motion: reduce) { .spin { animation-duration: 3s; } }
`;

const n = (value: number) => value.toLocaleString('en-US');
/** What happened, and what to do about it. */
export function say(notice: Notice): [string, string] {
  if (notice.kind === 'searching') return ['Looking for posts that fit…', `${n(notice.checked)} checked, ${n(notice.found)} found`];
  if (notice.kind === 'stuck') return ["LinkedIn isn't sending more posts", 'Check your internet connection, or refresh the feed.'];
  if (notice.kind === 'full') return [`${n(notice.found)} of ${n(notice.checked)} posts shown`, 'LinkedIn runs out of memory if more load at once. Refreshing starts again from the top, so many posts will be the same.'];
  if (notice.kind === 'done') return [`${notice.found ? n(notice.found) : 'No'} new ${notice.found === 1 ? 'post fits' : 'posts fit'} your filters`, `The rest are older than you asked for. ${notice.tip}`.trim()];
  const found = notice.kind === 'paused' ? notice.found : 0;
  return [`${found ? n(found) : 'None'} of ${n(notice.checked)} posts ${found === 1 ? 'fits' : 'fit'} your filters`, notice.tip];
}

/** The message over the feed. It lives in a shadow root, so LinkedIn's styles and our own observer never see it. */
export function createNotice(onMore: () => void, onEdit?: () => void) {
  // Built piece by piece and styled from script, because in the Android app LinkedIn's content rules apply to us too.
  const host = document.createElement('linkedin-cockpit-notice');
  const root = host.attachShadow({ mode: 'open' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLE);
  root.adoptedStyleSheets = [sheet];
  const make = (tag: string, name = '') => Object.assign(document.createElement(tag), { className: name });
  const box = make('div', 'box');
  box.setAttribute('role', 'status');
  box.toggleAttribute('data-phone', !!import.meta.env.PHONE);
  box.hidden = true;
  const spin = make('div', 'spin');
  const words = make('div');
  const title = make('strong');
  const tip = make('span', 'tip');
  words.append(title, tip);
  const actions = make('div', 'actions');
  const button = (text: string, name: string, run: () => void) => {
    const el = make('button', name) as HTMLButtonElement;
    el.type = 'button';
    el.textContent = text;
    el.addEventListener('click', run);
    actions.append(el);
    return el;
  };
  // The Android app catches this address and starts the page afresh, as a plain reload keeps the old feed in memory for a while.
  const refresh = button('Refresh feed', 'main', () => { if (import.meta.env.PHONE) location.href = 'linkedin-cockpit:refresh'; else location.reload(); });
  const edit = onEdit && button('Edit filters', 'main', onEdit);
  const more = button('Check more posts', '', onMore);
  box.append(spin, words, actions);
  root.append(box);
  const write = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };
  return {
    show(notice: Notice | null) {
      if (!host.isConnected) document.documentElement?.append(host);
      box.hidden = !notice;
      if (!notice) return;
      const [what, advice] = say(notice);
      write(title, what);
      write(tip, advice);
      box.dataset.kind = notice.kind;
      // LinkedIn has a display setting of its own, apart from the computer's.
      box.dataset.theme = document.body?.dataset.colorScheme ?? 'light';
      // In the middle of the feed's column, clear of LinkedIn's tabs above and its messages on the right.
      const feed = findFeed(document)?.getBoundingClientRect();
      box.style.left = feed?.width ? `${Math.round(feed.left + feed.width / 2)}px` : '';
      spin.hidden = notice.kind !== 'searching';
      more.hidden = notice.kind !== 'paused' && notice.kind !== 'empty';
      const restart = notice.kind === 'full' || notice.kind === 'stuck';
      refresh.hidden = !restart && notice.kind !== 'done';
      write(refresh, notice.kind === 'done' ? 'Search again' : 'Refresh feed');
      refresh.className = notice.kind === 'done' && edit ? '' : 'main';
      if (edit) edit.hidden = restart;
      actions.hidden = notice.kind === 'searching' || [...actions.children].every((el) => (el as HTMLElement).hidden);
    },
    remove: () => host.remove(),
  };
}
