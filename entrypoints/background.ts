import { hasAgreed, onAgreed, OPEN_REQUEST } from '../lib/settings';

export default defineBackground(() => {
  void browser.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true });
  // Chrome only opens the panel right after a click, so this must not wait for anything first.
  browser.runtime.onMessage.addListener((message: unknown, sender: { tab?: { id?: number } }) => {
    if (message === OPEN_REQUEST && sender.tab?.id !== undefined) void browser.sidePanel?.open({ tabId: sender.tab.id });
  });
  // A mark on the icon until you have agreed, because nothing is filtered before that.
  void hasAgreed().then((agreed) => {
    void browser.action.setBadgeText({ text: agreed ? '' : '!' });
    if (!agreed) onAgreed(() => void browser.action.setBadgeText({ text: '' }));
  });
});
