/** Stands in for the extension's `browser` inside the control panel. `Cockpit` is provided by the app. */
declare const Cockpit: {
  load(): string;
  save(json: string): void;
  ask(id: number, message: string): void;
  hide(): void;
  outside(url: string): void;
  isOpen(): boolean;
  open(url: string): void;
  version(): string;
};
type OnChange = (changes: Record<string, { newValue?: unknown }>, area: string) => void;

const onChange = new Set<OnChange>();
const waiting = new Map<number, (answer: unknown) => void>();
let lastId = 0;
let lastAnswer: unknown = null;
(window as any).linkedinCockpitReply = (id: number, answer: unknown) => {
  lastAnswer = answer;
  waiting.get(id)?.(answer);
  waiting.delete(id);
};

export const browser = {
  storage: {
    local: {
      get: async () => ({ settings: JSON.parse(Cockpit.load()) ?? undefined }),
      set: async ({ settings }: { settings: unknown }) => {
        Cockpit.save(JSON.stringify(settings));
        for (const cb of onChange) cb({ settings: { newValue: settings } }, 'local');
      },
    },
    onChanged: {
      addListener: (cb: OnChange) => void onChange.add(cb),
      removeListener: (cb: OnChange) => void onChange.delete(cb),
    },
  },
  // There is one "tab": the LinkedIn page behind the panel.
  tabs: {
    query: async () => [{ id: 1 }],
    sendMessage: (_id: number, message: { cockpit?: string } | string) =>
      new Promise((resolve) => {
        // The panel keeps running while it is closed. Leave the feed alone then, to save battery.
        if (!Cockpit.isOpen()) return resolve(lastAnswer);
        waiting.set(++lastId, resolve);
        Cockpit.ask(lastId, JSON.stringify(message));
        // The panel covers the post it goes to.
        if (typeof message === 'object' && message.cockpit === 'show') Cockpit.hide();
      }),
    update: async (_id: number, { url }: { url: string }) => Cockpit.open(url),
    create: async ({ url }: { url: string }) => (new URL(url).hostname === 'www.linkedin.com' ? Cockpit.open(url) : Cockpit.outside(url)),
  },
  runtime: { getManifest: () => ({ version: Cockpit.version() }) },
};
