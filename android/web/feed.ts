/** Runs in LinkedIn's page before its own code: the extension's filter, unchanged. */
import filter from '../../entrypoints/filter.content/index';
import { findCards, findScroller, isFilteredPath } from '../../lib/linkedin-adapter';
import { COUNT_REQUEST } from '../../lib/settings';
import { bridge } from './feed-browser';

/** What there is to see: 'ready' for posts, our own message or a page such as sign-in, 'page' for the feed or a search without posts. */
function look(): 'ready' | 'page' | '' {
  if (!document.querySelector('main, [role="main"], input, button, [role="button"]')) return '';
  if (!isFilteredPath(location.pathname)) return 'ready';
  const post = findCards(document).some((card) => card.getBoundingClientRect().height > 0 && !card.hasAttribute('data-linkedin-cockpit-hidden'));
  const message = document.querySelector('linkedin-cockpit-notice')?.shadowRoot?.querySelector('[role="status"]:not([hidden])');
  return post || message ? 'ready' : 'page';
}

const hasDraft = () => [...document.querySelectorAll('[contenteditable="true"], textarea')].some((el) => (el instanceof HTMLTextAreaElement ? el.value : el.textContent ?? '').trim());
/** Whether pulling down may reload: only at the top of the posts, with no window open over it and nothing half written. */
const canRefresh = () => isFilteredPath(location.pathname) && findScroller(document).scrollTop <= 0 && !document.querySelector('dialog[open], [role="dialog"]') && !hasDraft();

// Only the page itself, not the frames inside it.
if (window.top === window) {
  // Android's WebView has no passkeys, and LinkedIn's sign-in page shows an error when it can't ask about them. Answer no.
  (window as any).PublicKeyCredential ??= Object.assign(function PublicKeyCredential() {}, {
    isConditionalMediationAvailable: async () => false,
    isUserVerifyingPlatformAuthenticatorAvailable: async () => false,
  });
  // The extension's lifetime helper. Here the script always lives as long as the page.
  const ctx = {
    isInvalid: false,
    setTimeout: (run: () => void, ms: number) => window.setTimeout(run, ms),
    setInterval: (run: () => void, ms: number) => window.setInterval(run, ms),
    addEventListener: (target: EventTarget, type: string, run: EventListener, options?: AddEventListenerOptions) =>
      target.addEventListener(type, run, options),
    onInvalidated: () => {},
  } as any;
  (window as any).__linkedinCockpit = { set: bridge.set, count: () => bridge.ask(COUNT_REQUEST), look, canRefresh };
  void filter.main(ctx);
}
