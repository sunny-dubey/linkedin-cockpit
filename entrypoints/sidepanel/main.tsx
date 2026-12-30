import './style.css';
import { render, type ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';
import logo from '../../assets/icon.svg?inline';
import { nudge, STEPS, toCount, toPosition, type End, type Scale } from '../../lib/scale';
import {
  agree, COUNT_REQUEST, FILTERS, hasAgreed, loadSettings, onAgreed, onSettings, parseCount, resetFilters, sameSettings, saveSettings, TYPE_KEYS, TYPE_NAMES, WHO_KEYS, WHO_NAMES,
  type LiveCount, type Settings,
} from '../../lib/settings';

// Set when building the Android app, which shows this panel as a sheet over the feed.
const PHONE = !!import.meta.env.PHONE;
const SAVE_DELAY_MS = 1_000;
const format = (n: number | null) => (n === null ? '' : n.toLocaleString('en-US'));

/** Saves a second after you stop typing, or right away when you leave the field or press Enter. */
function useDraft<T>(value: string, read: (text: string) => T | undefined, onSave: (value: T) => void) {
  // Holds what you are typing, so a refresh of the panel cannot erase it.
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // The timer must use the newest onSave, or it could undo a change to another field.
  const newest = useRef(onSave);
  newest.current = onSave;
  const save = (text: string) => {
    clearTimeout(timer.current);
    const next = read(text);
    if (next !== undefined) newest.current(next);
  };
  return {
    invalid: draft !== null && read(draft) === undefined,
    field: {
      value: draft ?? value, autocomplete: 'off', spellcheck: false,
      onInput: (e: { currentTarget: { value: string } }) => {
        const text = e.currentTarget.value;
        setDraft(text);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => save(text), SAVE_DELAY_MS);
      },
      onBlur: () => setDraft(null),
      onChange: (e: { currentTarget: { value: string } }) => save(e.currentTarget.value),
    },
  };
}

function CountField(p: { label: string; value: number | null; onSave: (v: number | null) => void }) {
  const { field, invalid } = useDraft(format(p.value), parseCount, p.onSave);
  return <input type="text" inputMode="numeric" aria-label={p.label} aria-invalid={invalid} placeholder="Any" onFocus={(e) => e.currentTarget.select()} {...field} />;
}

function WordsField(p: { label: string; example: string; value: string; onSave: (v: string) => void }) {
  const { field } = useDraft(p.value, (text) => text, p.onSave);
  return (
    <label class="words">
      <span>{p.label}</span>
      <input type="text" placeholder={p.example} {...field} />
    </label>
  );
}

/** Asks the LinkedIn page in front of you how many posts it is showing. */
function useLiveCount(): LiveCount | null {
  const [count, setCount] = useState<LiveCount | null>(null);
  useEffect(() => {
    let stopped = false;
    const ask = async () => {
      let next: LiveCount | null = null;
      try {
        const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
        if (tab?.id !== undefined) next = (await browser.tabs.sendMessage(tab.id, COUNT_REQUEST)) ?? null;
      } catch { /* not a LinkedIn page */ }
      if (!stopped) setCount(next);
    };
    void ask();
    const timer = setInterval(ask, 1_000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);
  return count;
}

/** The bar along the top, like LinkedIn's own. */
function Top({ onReset }: { onReset?: () => void }) {
  return (
    <header>
      <img src={logo} alt="" />
      <h1>LinkedIn Cockpit</h1>
      {onReset && <button type="button" class="quiet" onClick={onReset}>Reset</button>}
    </header>
  );
}

/** How much of your feed is showing. */
function Summary({ live }: { live: LiveCount | null }) {
  const counts = !!live?.feed && live.total > 0;
  const status = counts ? `${format(live.shown)} of ${format(live.total)} posts shown`
    : live?.feed ? 'Loading…' : live ? 'This page is not filtered' : PHONE ? 'Loading…' : 'Open or refresh LinkedIn';
  return (
    <div class="card summary">
      <p class="live">{status}</p>
      {counts && <div class="meter" aria-hidden="true"><span style={{ width: `${(live.shown / live.total) * 100}%` }} /></div>}
      {live && !live.feed && <p>Go to your home feed to see your filters at work.</p>}
      {live?.feed && live.warning && <p role="status" class="warning">{live.warning}</p>}
    </div>
  );
}

const ICONS = {
  Ads: 'M4 10v4h3l9 4.5v-13L7 10zM19 9.5c1.3 1.4 1.3 3.6 0 5M7.5 14l1.5 5.5',
  Recruiters: 'M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-4 3-6 7-6 1 0 2 .1 2.900.4M15.500 15.500l5 5M20.500 15.500l-5 5',
  OnlyRecruiters: 'M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-4 3-6 7-6 1 0 2 .1 2.900.4M14.500 18.500l2.500 2.500 4.500-5',
  Hiring: 'M3.500 8h17v11.500h-17zM9 8V5h6v3M3.500 13h17M12 11.800v2.400',
  Suggestions: 'M9 11a3.5 3.5 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-4 2.800-6 6.500-6s6.500 2 6.500 6M19 8v6M16 11h6',
  Activity: 'M7 11v9H3.500v-9zM7 11l4-7.500c1.700 0 2.600 1.200 2.300 2.800L12.800 9.500h5.700c1.300 0 2.200 1.200 1.900 2.400l-1.500 6.400A2.200 2.200 0 0 1 16.800 20H7',
  Headline: 'M3.500 5h17v14h-17zM9 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5.800 16c.3-1.700 1.500-2.500 3.200-2.500s2.900.800 3.200 2.500M15 9.500h3M15 13h3',
  Words: 'M4 6h16M4 11h16M4 16h10',
  Reactions: 'M12 20.500C5.500 16 3 12.700 3 9.200A4.700 4.700 0 0 1 12 7a4.700 4.700 0 0 1 9 2.200c0 3.500-2.500 6.800-9 11.300z',
  Comments: 'M4 5h16v12H11l-4 3.500V17H4zM8.500 9.500h7M8.500 12.800h4',
};

function Switch(p: { icon: keyof typeof ICONS; label: string; note?: string; checked: boolean; onChange: (on: boolean) => void; children?: ComponentChildren }) {
  return (
    <section>
      <label class="switch">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[p.icon]} /></svg>
        <span>{p.label}{p.note && <small>{p.note}</small>}</span>
        <input type="checkbox" role="switch" aria-label={p.label} checked={p.checked} onChange={(e) => p.onChange(e.currentTarget.checked)} />
      </label>
      {p.children}
    </section>
  );
}

/** Buttons you can mix. One always stays on, or there would be nothing to show. */
function Mix<K extends string>(p: { title: string; keys: readonly K[]; names: Record<K, string>; on: Record<K, boolean>; onChange: (on: Record<K, boolean>) => void }) {
  const count = p.keys.filter((key) => p.on[key]).length;
  return (
    <section class="card" role="group" aria-label={p.title}>
      <div class="title">
        <h2>{p.title}</h2>
        {count < p.keys.length && (
          <>
            <span>{count} of {p.keys.length}</span>
            <button type="button" class="link" onClick={() => p.onChange(Object.fromEntries(p.keys.map((key) => [key, true])) as Record<K, boolean>)}>Select all</button>
          </>
        )}
      </div>
      <div class="mix">
        {p.keys.map((key) => {
          const last = p.on[key] && count === 1;
          return (
            <button key={key} type="button" aria-pressed={p.on[key]} aria-disabled={last} title={last ? 'At least one stays on' : undefined}
              onClick={() => last || p.onChange({ ...p.on, [key]: !p.on[key] })}>{p.names[key]}</button>
          );
        })}
      </div>
    </section>
  );
}

const AGES: [string, number | null][] = [['Any time', null], ['Past 24 hours', 24], ['Past 3 days', 72], ['Past week', 168]];
function Age(p: { value: number | null; onChange: (hours: number | null) => void }) {
  return (
    <section class="card" role="group" aria-label="Date posted">
      <div class="title"><h2>Date posted</h2></div>
      <div class="mix">
        {AGES.map(([name, hours]) => <button key={name} type="button" aria-pressed={p.value === hours} onClick={() => p.onChange(hours)}>{name}</button>)}
      </div>
    </section>
  );
}

/** Dragging previews the numbers. They are saved when you let go. */
function Slider(p: {
  name: string; scale: Scale; min: number | null; max: number | null;
  onPreview: (min: number | null, max: number | null) => void;
  onSave: () => void;
}) {
  const low = p.min === null ? 0 : toPosition(p.min, p.scale);
  const high = p.max === null ? STEPS : toPosition(p.max, p.scale);
  const say = (n: number | null) => (n === null ? 'no limit' : format(n));
  const shared = { type: 'range', min: 0, max: STEPS, step: 'any', onChange: p.onSave } as const;
  const move = (e: { currentTarget: HTMLInputElement }, end: End) => {
    const position = Number(e.currentTarget.value);
    // The ends cannot cross.
    const stop = end === 'low' ? Math.min(position, high) : Math.max(position, low);
    if (stop !== position) e.currentTarget.value = String(stop);
    const count = stop === position ? toCount(position, p.scale, end) : end === 'low' ? p.max : p.min;
    if (end === 'low') p.onPreview(count, p.max);
    else p.onPreview(p.min, count);
  };
  const press = (e: KeyboardEvent, end: End) => {
    const by = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!by || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const count = nudge(end === 'low' ? p.min : p.max, by, p.scale, end);
    // The ends cannot cross here either.
    if (end === 'low') p.onPreview(count !== null && p.max !== null ? Math.min(count, p.max) : count, p.max);
    else p.onPreview(p.min, count !== null && p.min !== null ? Math.max(count, p.min) : count);
    p.onSave();
  };
  return (
    <div class="slider" style={{ '--low': low / STEPS, '--high': high / STEPS }}>
      <input {...shared} value={low} style={{ zIndex: low > STEPS / 2 ? 2 : 1 }}
        aria-label={`${p.name}, lower end`} aria-valuetext={say(p.min)} onInput={(e) => move(e, 'low')} onKeyDown={(e) => press(e, 'low')} />
      <input {...shared} value={high} style={{ zIndex: 1 }}
        aria-label={`${p.name}, upper end`} aria-valuetext={say(p.max)} onInput={(e) => move(e, 'high')} onKeyDown={(e) => press(e, 'high')} />
    </div>
  );
}

/** Shown before anything is read. */
function Welcome() {
  return (
    <>
      <Top />
      <main>
        <div class="card welcome">
        <h2>Before you start</h2>
        <p>To filter your feed, LinkedIn Cockpit reads the posts LinkedIn shows you: their authors, headlines, text, and reaction and comment counts.</p>
        <p>This stays on your device. Nothing is sent to anyone.</p>
        <button type="button" onClick={() => void agree()}>Turn on filtering</button>
        </div>
      </main>
    </>
  );
}

function Start() {
  const [agreed, setAgreed] = useState<boolean | null>(null);
  useEffect(() => {
    onAgreed(() => setAgreed(true));
    void hasAgreed().then((yes) => setAgreed((now) => now || yes));
  }, []);
  return agreed === null ? null : agreed ? <App /> : <Welcome />;
}

const SCALES = { Reactions: { bottom: 1, top: 1e4 }, Comments: { bottom: 1, top: 1e3 } };

function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const live = useLiveCount();
  // The newest settings, including what is being dragged right now.
  const latest = useRef<Settings | null>(null);
  latest.current = settings;
  useEffect(() => {
    void loadSettings().then(setSettings);
    return onSettings(setSettings);
  }, []);
  if (!settings) return null;
  const s = settings;
  const preview = (patch: Partial<Settings>) => setSettings((latest.current = { ...latest.current!, ...patch }));
  const save = () => void saveSettings(latest.current!);
  const update = (patch: Partial<Settings>) => {
    preview(patch);
    save();
  };
  return (
    <>
      <Top onReset={sameSettings(s, resetFilters(s)) ? undefined : () => update(resetFilters(s))} />
      <main>
        <Summary live={live} />
        <div class="card">
          <h2>Clean up your feed</h2>
          <Switch icon="Ads" label="Hide ads" checked={s.hideAds} onChange={(hideAds) => update({ hideAds })} />
          <Switch icon="Recruiters" label="Hide recruiters" checked={s.hideRecruiters} onChange={(hideRecruiters) => update(hideRecruiters ? { hideRecruiters, onlyRecruiters: false } : { hideRecruiters })} />
          <Switch icon="OnlyRecruiters" label="Show only recruiters" note="People whose headline says they recruit" checked={s.onlyRecruiters} onChange={(onlyRecruiters) => update(onlyRecruiters ? { onlyRecruiters, hideRecruiters: false } : { onlyRecruiters })} />
          <Switch icon="Hiring" label="Show only hiring posts" note="Posts that offer a job, from anyone" checked={s.onlyHiring} onChange={(onlyHiring) => update({ onlyHiring })} />
          <Switch icon="Suggestions" label="Hide people to follow" checked={s.hideSuggestions} onChange={(hideSuggestions) => update({ hideSuggestions })} />
          <Switch icon="Activity" label="Hide network activity" note="Posts you see only because someone liked, commented or follows the author" checked={s.hideActivity} onChange={(hideActivity) => update({ hideActivity })} />
        </div>
        <Mix title="Post types" keys={TYPE_KEYS} names={TYPE_NAMES} on={s.types} onChange={(types) => update({ types })} />
        <Mix title="Posts from" keys={WHO_KEYS} names={WHO_NAMES} on={s.who} onChange={(who) => update({ who })} />
        <div class="card">
          <h2>Words</h2>
        <Switch icon="Headline" label="Filter by headline" note="What people say they do, under their name" checked={s.useHeadline} onChange={(useHeadline) => update({ useHeadline })}>
          {s.useHeadline && (
            <>
              <WordsField label="Hide if it has" example="coach, influencer" value={s.headlineHide} onSave={(headlineHide) => update({ headlineHide })} />
              <WordsField label="Show only if it has" example="engineer, founder" value={s.headlineOnly} onSave={(headlineOnly) => update({ headlineOnly })} />
              <p>Put commas between words. End one with * to match more, so <b>market*</b> also finds marketing.</p>
            </>
          )}
        </Switch>
        <Switch icon="Words" label="Filter by words in the post" checked={s.useWords} onChange={(useWords) => update({ useWords })}>
          {s.useWords && (
            <>
              <WordsField label="Hide if it has" example="#opentowork, webinar" value={s.wordsHide} onSave={(wordsHide) => update({ wordsHide })} />
              <WordsField label="Show only if it has" example="golang, kubernetes" value={s.wordsOnly} onSave={(wordsOnly) => update({ wordsOnly })} />
            </>
          )}
        </Switch>
        </div>
        <div class="card">
          <h2>Engagement</h2>
          {FILTERS.map((kind) => {
          const [use, lo, hi] = [`use${kind}`, `min${kind}`, `max${kind}`] as const;
          const name = kind.toLowerCase();
          return (
            <Switch key={kind} icon={kind} label={`Filter by ${name}`} checked={s[use]} onChange={(on) => update({ [use]: on })}>
              {s[use] && (
                <>
                  <div class="counts">
                    <CountField label={`Minimum ${name}`} value={s[lo]} onSave={(v) => update({ [lo]: v })} />
                    <span>to</span>
                    <CountField label={`Maximum ${name}`} value={s[hi]} onSave={(v) => update({ [hi]: v })} />
                  </div>
                  <Slider name={kind} scale={SCALES[kind]} min={s[lo]} max={s[hi]} onSave={save} onPreview={(min, max) => preview({ [lo]: min, [hi]: max })} />
                </>
              )}
            </Switch>
          );
          })}
        </div>
        <Age value={s.maxAgeHours} onChange={(maxAgeHours) => update({ maxAgeHours })} />
      </main>
      <footer>Version {browser.runtime.getManifest().version}</footer>
    </>
  );
}

render(PHONE ? <App /> : <Start />, document.getElementById('app')!);
