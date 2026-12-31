import './style.css';
import { render, type ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';
import logo from '../../assets/icon.svg?inline';
import { searchUrl } from '../../lib/search';
import {
  agree, COUNT_REQUEST, hasAgreed, loadSettings, onAgreed, onSettings, resetFilters, sameSettings, saveSettings, TYPE_KEYS, TYPE_NAMES,
  type LiveCount, type Order, type Settings,
} from '../../lib/settings';

// Set when building the Android app, which shows this panel as a sheet over the feed.
const PHONE = !!import.meta.env.PHONE;
const SAVE_DELAY_MS = 1_000;
const format = (n: number) => n.toLocaleString('en-US');

/** Saves a second after you stop typing, or right away when you leave the field or press Enter. */
function useDraft(value: string, onSave: (value: string) => void) {
  // Holds what you are typing, so a refresh of the panel cannot erase it.
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // The timer must use the newest onSave, or it could undo a change to another field.
  const newest = useRef(onSave);
  newest.current = onSave;
  const save = (text: string) => {
    clearTimeout(timer.current);
    newest.current(text);
  };
  return {
    value: draft ?? value, autocomplete: 'off', spellcheck: false,
    onInput: (e: { currentTarget: { value: string } }) => {
      const text = e.currentTarget.value;
      setDraft(text);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => save(text), SAVE_DELAY_MS);
    },
    onBlur: () => setDraft(null),
    onChange: (e: { currentTarget: { value: string } }) => save(e.currentTarget.value),
  };
}

function WordsField(p: { label: string; example: string; value: string; onSave: (v: string) => void }) {
  const field = useDraft(p.value, p.onSave);
  return (
    <label class="words">
      <span>{p.label}</span>
      <input type="text" placeholder={p.example} {...field} />
    </label>
  );
}

/** Asks the LinkedIn page in front of you. */
async function askPage(message: string | Order): Promise<LiveCount | null> {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    return tab?.id === undefined ? null : (await browser.tabs.sendMessage(tab.id, message)) ?? null;
  } catch {
    return null; // not a LinkedIn page
  }
}

/** What the page has, asked every second, and a way to tell it what you pressed. */
function useLiveCount(): [LiveCount | null, (order: Order) => void] {
  const [count, setCount] = useState<LiveCount | null>(null);
  useEffect(() => {
    let stopped = false;
    const ask = async () => {
      const next = await askPage(COUNT_REQUEST);
      if (!stopped) setCount(next);
    };
    void ask();
    const timer = setInterval(ask, 1_000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);
  return [count, (order) => void askPage(order).then((next) => next && setCount(next))];
}

/** The bar along the top, like LinkedIn's own. */
function Top({ onReset }: { onReset?: () => void }) {
  return (
    <header>
      <img src={logo} alt="" />
      <h1>Feed Cockpit</h1>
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
      {live && !live.feed && <p>Your filters work on your home feed and in searches for posts.</p>}
      {live?.feed && live.warning && <p role="status" class="warning">{live.warning}</p>}
    </div>
  );
}

const ICONS = {
  Ads: 'M4 10v4h3l9 4.5v-13L7 10zM19 9.5c1.3 1.4 1.3 3.6 0 5M7.5 14l1.5 5.5',
  Hiring: 'M3.500 8h17v11.500h-17zM9 8V5h6v3M3.500 13h17M12 11.800v2.400',
  Activity: 'M7 11v9H3.500v-9zM7 11l4-7.500c1.700 0 2.600 1.200 2.300 2.800L12.800 9.500h5.700c1.300 0 2.200 1.200 1.900 2.400l-1.500 6.400A2.200 2.200 0 0 1 16.800 20H7',
  Headline: 'M3.500 5h17v14h-17zM9 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5.800 16c.3-1.700 1.500-2.500 3.200-2.500s2.900.800 3.200 2.500M15 9.500h3M15 13h3',
  Fit: 'M12 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM4.500 20c.6-3.800 3.300-5.500 7.500-5.500M14.500 18l2 2 4-4.500',
  Words: 'M4 6h16M4 11h16M4 16h10',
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
    <section role="group" aria-label={p.title}>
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

const RECRUITERS: [string, Settings['recruiters']][] = [['Everyone', 'all'], ['Hide recruiters', 'hide'], ['Only recruiters', 'only']];
const REACTIONS = [10, 50, 100, 500];
/** Buttons of which one is on. */
function Choice<T>(p: { title: string; note?: string; options: [string, T][]; value: T; onChange: (value: T) => void }) {
  return (
    <section class="card" role="group" aria-label={p.title}>
      <div class="title"><h2>{p.title}</h2></div>
      <div class="mix">
        {p.options.map(([name, value]) => <button key={name} type="button" aria-pressed={p.value === value} onClick={() => p.onChange(value)}>{name}</button>)}
      </div>
      {p.note && <p>{p.note}</p>}
    </section>
  );
}

const HOUR = 60;
const DAY = 24 * HOUR;
const AGES: [string, number | null][] = [['Any time', null], ['30 minutes', 30], ['1 hour', HOUR], ['3 hours', 3 * HOUR], ['24 hours', DAY], ['3 days', 3 * DAY], ['1 week', 7 * DAY]];
const UNITS: [string, number][] = [['minutes', 1], ['hours', HOUR], ['days', DAY]];
interface Span { count: number; unit: number }
/** 90 as 90 minutes, and 120 as 2 hours. */
const toSpan = (minutes: number): Span => {
  const unit = [DAY, HOUR].find((u) => minutes % u === 0) ?? 1;
  return { count: minutes / unit, unit };
};

function OwnAge(p: { span: Span; onChange: (span: Span) => void }) {
  const field = useDraft(String(p.span.count), (text) => {
    const count = Number(text);
    if (Number.isInteger(count) && count > 0 && count < 10_000) p.onChange({ ...p.span, count });
  });
  return (
    <div class="own">
      <span>Past</span>
      <input type="text" inputMode="numeric" maxLength={4} aria-label="How many" onFocus={(e) => e.currentTarget.select()} {...field} />
      <select aria-label="Minutes, hours or days" value={p.span.unit} onChange={(e) => p.onChange({ ...p.span, unit: Number(e.currentTarget.value) })}>
        {UNITS.map(([name, unit]) => <option key={name} value={unit}>{name}</option>)}
      </select>
    </div>
  );
}

function Age(p: { value: number | null; onChange: (minutes: number | null) => void }) {
  // What you chose yourself, so "60 minutes" does not turn into the button for 1 hour.
  const [mine, setMine] = useState<Span | null>(null);
  const known = AGES.some(([, minutes]) => minutes === p.value);
  const own = p.value === null ? null : mine && mine.count * mine.unit === p.value ? mine : known ? null : toSpan(p.value);
  const choose = (span: Span) => {
    setMine(span);
    p.onChange(span.count * span.unit);
  };
  return (
    <section class="card" role="group" aria-label="Date posted">
      <div class="title"><h2>Date posted</h2></div>
      <div class="mix">
        {AGES.map(([name, minutes]) => (
          <button key={name} type="button" aria-pressed={!own && p.value === minutes} onClick={() => { setMine(null); p.onChange(minutes); }}>{name}</button>
        ))}
        <button type="button" aria-pressed={!!own} onClick={() => own || choose(toSpan(p.value ?? 2 * HOUR))}>Custom</button>
      </div>
      {own && <OwnAge span={own} onChange={choose} />}
      {p.value !== null && p.value < DAY && <p>Few posts in your feed are this new. <b>Find openings</b> shows the newest first. Or set <b>Sort by</b> to <b>Recent</b> on your feed, again after each refresh.</p>}
    </section>
  );
}

/** Opens a page in the LinkedIn tab in front of you, or in a new tab when that is another site. */
async function openPage(url: string) {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    // Only LinkedIn answers. This way the extension needs no permission to see your other tabs.
    await browser.tabs.sendMessage(tab!.id!, COUNT_REQUEST);
    await browser.tabs.update(tab!.id!, { url });
  } catch {
    await browser.tabs.create({ url });
  }
}

function FindJobs({ settings, onRole }: { settings: Settings; onRole: (role: string) => void }) {
  const field = useDraft(settings.role, onRole);
  const find = (e: Event) => {
    e.preventDefault();
    const role = String(new FormData(e.currentTarget as HTMLFormElement).get('role') ?? '').trim();
    onRole(role);
    void openPage(searchUrl({ ...settings, role }));
  };
  return (
    <form class="card find" onSubmit={find}>
      <h2>Find openings</h2>
      <label class="words">
        <span>Role</span>
        <input type="text" name="role" placeholder="backend engineer" maxLength={100} enterKeyHint="search" {...field} />
      </label>
      <button type="submit">Find openings</button>
      <p>Searches LinkedIn for posts with a real job attached, newest first.{settings.recruiters === 'only' && <> <b>Only recruiters</b> isn't used here, as colleagues share jobs too.</>}</p>
      {settings.maxAgeMinutes !== null && settings.maxAgeMinutes < DAY && <p>Your date filter hides posts older than {settings.maxAgeMinutes < HOUR ? `${settings.maxAgeMinutes} minutes` : `${Math.floor(settings.maxAgeMinutes / HOUR)} ${settings.maxAgeMinutes < 2 * HOUR ? 'hour' : 'hours'}`}. Few jobs are shared that fast, so try 24 hours.</p>}
    </form>
  );
}

type Row = LiveCount['openings'][number];
const ago = (minutes: number) => (minutes < 1 ? 'just now' : minutes < HOUR ? `${minutes}m ago` : minutes < DAY ? `${Math.floor(minutes / HOUR)}h ago` : minutes < 7 * DAY ? `${Math.floor(minutes / DAY)}d ago` : `${Math.floor(minutes / (7 * DAY))}w ago`);
const titleOf = ({ roles }: Row) => (roles.length ? roles.slice(0, 2).map((r) => r.value).join(' / ') + (roles.length > 2 ? ` and ${roles.length - 2} more` : '') : 'Role not stated');

function CopyEmail({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      // The Android app's panel may not use the clipboard this way.
      const field = Object.assign(document.createElement('textarea'), { value: email });
      document.body.append(field);
      field.select();
      document.execCommand('copy');
      field.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2_000);
  };
  return <button type="button" class="main" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy email'}</button>;
}

function OpeningRow({ row, tell }: { row: Row; tell: (order: Order) => void }) {
  const { company, place, years, pay, contact, ask } = row;
  const facts: [string, { value: string } | undefined][] = [['Company', company], ['Place', place], ['Experience', years], ['Pay', pay]];
  const words = [...new Set([...row.roles, company, place, years, pay, contact, ...ask].flatMap((f) => f?.from ?? []))];
  return (
    <article class="opening" aria-label={titleOf(row)}>
      <h3>{titleOf(row)}</h3>
      <dl>
        {facts.map(([name, f]) => <div key={name}><dt>{name}</dt><dd class={f ? undefined : 'unsaid'}>{f?.value ?? 'Not stated'}</dd></div>)}
        {ask.length > 0 && <div class="ask"><dt>Ask</dt><dd>{ask.map((a) => <span key={a.value}>{a.value}</span>)}</dd></div>}
        {contact?.kind === 'email' && <div><dt>Email</dt><dd>{contact.value}</dd></div>}
      </dl>
      <p>{[row.by && `By ${row.by}`, row.ageMinutes !== undefined && ago(row.ageMinutes), row.posts > 1 && `shared in ${row.posts} posts`].filter(Boolean).join(' · ')}</p>
      <div class="acts">
        {contact?.kind === 'email' && <CopyEmail email={contact.value} />}
        {contact && contact.kind !== 'email' && (
          <button type="button" class="main" title={contact.value} onClick={() => void browser.tabs.create({ url: contact.value })}>
            {contact.kind === 'job' ? 'Open LinkedIn job' : `Apply on ${new URL(contact.value).hostname}`}
          </button>
        )}
        <button type="button" onClick={() => tell({ cockpit: 'show', id: row.id })}>Go to post</button>
        <button type="button" onClick={() => tell({ cockpit: 'check', key: row.key, on: true })}>Done</button>
      </div>
      {words.length > 0 && (
        <details>
          <summary>Words from the post</summary>
          {words.map((w) => <blockquote key={w}>{w}</blockquote>)}
        </details>
      )}
    </article>
  );
}

/** The openings in the posts that show, and an end to them. */
function Openings({ live, tell }: { live: LiveCount; tell: (order: Order) => void }) {
  const left = live.openings.filter((o) => !o.checked);
  const checked = live.openings.filter((o) => o.checked);
  const posts = `${format(live.total)} ${live.total === 1 ? 'post' : 'posts'}`;
  const count = live.openings.length;
  const more = <button type="button" onClick={() => tell({ cockpit: 'more' })}>{live.waiting ? 'Looking…' : 'Check more posts'}</button>;
  return (
    <section class="openings" aria-label="Openings">
      {left.map((row) => <OpeningRow key={row.key} row={row} tell={tell} />)}
      <div class={`card end${left.length ? '' : ' done'}`} role="status">
        {left.length ? <h2>{format(left.length)} {left.length === 1 ? 'opening' : 'openings'} left in {posts}</h2>
          : <h2>{count ? "You've finished this round" : `No openings in ${posts}`}</h2>}
        {!left.length && <p>{count ? `${posts} read, ${format(count)} ${count === 1 ? 'opening' : 'openings'} checked. You can stop here.` : 'Check more posts, or loosen your filters.'}</p>}
        {live.vague > 0 && <p>{format(live.vague)} more {live.vague === 1 ? 'post mentions' : 'posts mention'} hiring, but {live.vague === 1 ? "doesn't" : "don't"} name the employer or the job.</p>}
        {more}
      </div>
      {checked.length > 0 && (
        <details class="card more">
          <summary><h2>Done</h2><span>{format(checked.length)}</span></summary>
          {checked.map((row) => (
            <div class="put" key={row.key}>
              <span>{titleOf(row)}{row.company && `, ${row.company.value}`}</span>
              <button type="button" class="link" onClick={() => tell({ cockpit: 'check', key: row.key, on: false })}>Put back</button>
            </div>
          ))}
        </details>
      )}
      <p class="fine">Read from the words of each post by fixed rules, which can be wrong. Check the post before you apply, and never pay to get a job. Works for English. The list is gone when you close or refresh LinkedIn.</p>
    </section>
  );
}

function FitFields({ s, update }: { s: Settings; update: (patch: Partial<Settings>) => void }) {
  const years = useDraft(s.myYears === null ? '' : String(s.myYears), (text) => {
    const n = Number(text.trim().replace(',', '.'));
    if (!text.trim()) update({ myYears: null });
    else if (n >= 0 && n <= 60) update({ myYears: n });
  });
  return (
    <>
      <label class="words years">
        <span>Your years of experience</span>
        <input type="text" inputMode="decimal" maxLength={4} placeholder="2" {...years} />
      </label>
      <WordsField label="Places you want" example="Bengaluru, Pune" value={s.myPlaces} onSave={(myPlaces) => update({ myPlaces })} />
      <label class="check">
        <input type="checkbox" checked={s.myRemote} onChange={(e) => update({ myRemote: e.currentTarget.checked })} />
        <span>{s.myPlaces.trim() ? 'Remote is fine too' : 'Remote'}</span>
      </label>
      <WordsField label="Your skills" example="java, python" value={s.mySkills} onSave={(mySkills) => update({ mySkills })} />
      <p>One skill in common is enough. A post that leaves something out stays, marked <b>Not stated</b>. Details inside a picture can't be read. Works for English.{!s.onlyHiring && <> Only posts that offer a job are checked. To hide the others, turn on <b>Show only hiring posts</b>.</>}</p>
    </>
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
        <p>To filter your feed and list the openings in it, Feed Cockpit reads the posts LinkedIn shows you: their authors, headlines, text, contact details and reaction counts.</p>
        <p>This stays on your device, and posts are forgotten when you close the page. Nothing is sent to anyone.</p>
        <p>LinkedIn's rules don't allow tools like this one, and it may restrict accounts that use them. That is your choice to make.</p>
        <button type="button" onClick={() => void agree()}>Turn on Feed Cockpit</button>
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

function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [live, tell] = useLiveCount();
  const [view, setView] = useState<'openings' | 'filters'>('openings');
  // The newest settings, for a change that comes before the panel is drawn again.
  const latest = useRef<Settings | null>(null);
  latest.current = settings;
  useEffect(() => {
    void loadSettings().then(setSettings);
    return onSettings(setSettings);
  }, []);
  if (!settings) return null;
  const s = settings;
  const update = (patch: Partial<Settings>) => {
    setSettings((latest.current = { ...latest.current!, ...patch }));
    void saveSettings(latest.current);
  };
  const more = Number(s.useHeadline) + Number(TYPE_KEYS.some((k) => !s.types[k]));
  // A number saved by an older version stays a choice.
  const counts = [...new Set([...REACTIONS, ...(s.minReactions === null ? [] : [s.minReactions])])].sort((a, b) => a - b);
  return (
    <>
      <Top onReset={sameSettings(s, resetFilters(s)) ? undefined : () => update(resetFilters(s))} />
      <main>
        <nav class="views">
          <button type="button" aria-pressed={view === 'openings'} onClick={() => setView('openings')}>Openings</button>
          <button type="button" aria-pressed={view === 'filters'} onClick={() => setView('filters')}>Filters</button>
        </nav>
        <Summary live={live} />
        {view === 'openings' ? (
          <>
            <FindJobs settings={s} onRole={(role) => update({ role })} />
            {live?.feed && live.total > 0 && <Openings live={live} tell={tell} />}
          </>
        ) : (<>
        <div class="card">
          <h2>Clean up your feed</h2>
          <Switch icon="Ads" label="Hide ads and suggestions" note="Off unless you turn it on, because LinkedIn's rules don't allow hiding ads" checked={s.hideAds} onChange={(hideAds) => update({ hideAds })} />
          <Switch icon="Activity" label="Hide network activity" note="Posts you see only because someone liked, commented or follows the author" checked={s.hideActivity} onChange={(hideActivity) => update({ hideActivity })} />
          <Switch icon="Hiring" label="Show only hiring posts" note="Posts that offer a job, from anyone" checked={s.onlyHiring} onChange={(onlyHiring) => update({ onlyHiring })} />
        </div>
        <div class="card">
          <Switch icon="Fit" label="Show only jobs that fit me" note="By the years, place and skills a post asks for" checked={s.useFit} onChange={(useFit) => update({ useFit })}>
            {s.useFit && <FitFields s={s} update={update} />}
          </Switch>
        </div>
        <Choice title="Recruiters" options={RECRUITERS} value={s.recruiters} onChange={(recruiters) => update({ recruiters })}
          note={s.recruiters === 'only' ? 'Many job posts are by other people. To see those too, use Show only hiring posts instead.' : undefined} />
        <Age value={s.maxAgeMinutes} onChange={(maxAgeMinutes) => update({ maxAgeMinutes })} />
        <div class="card">
          <Switch icon="Words" label="Filter by words in the post" checked={s.useWords} onChange={(useWords) => update({ useWords })}>
            {s.useWords && (
              <>
                <WordsField label="Hide if it has" example="#opentowork, webinar" value={s.wordsHide} onSave={(wordsHide) => update({ wordsHide })} />
                <WordsField label="Show only if it has" example="golang, kubernetes" value={s.wordsOnly} onSave={(wordsOnly) => update({ wordsOnly })} />
                <p>Put commas between words. End one with * to match more, so <b>market*</b> also finds marketing.</p>
              </>
            )}
          </Switch>
        </div>
        <Choice title="Reactions" options={[['Any', null], ...counts.map((n): [string, number | null] => [`${format(n)}+`, n])]} value={s.minReactions} onChange={(minReactions) => update({ minReactions })}
          note={s.onlyHiring && s.minReactions !== null ? 'New job posts often have few reactions, so this hides many of them.' : undefined} />
        <details class="card more">
          <summary><h2>More filters</h2>{more > 0 && <span>{more} on</span>}</summary>
          <Switch icon="Headline" label="Filter by headline" note="What people say they do, under their name" checked={s.useHeadline} onChange={(useHeadline) => update({ useHeadline })}>
            {s.useHeadline && (
              <>
                <WordsField label="Hide if it has" example="coach, influencer" value={s.headlineHide} onSave={(headlineHide) => update({ headlineHide })} />
                <WordsField label="Show only if it has" example="engineer, founder" value={s.headlineOnly} onSave={(headlineOnly) => update({ headlineOnly })} />
              </>
            )}
          </Switch>
          <Mix title="Post types" keys={TYPE_KEYS} names={TYPE_NAMES} on={s.types} onChange={(types) => update({ types })} />
        </details>
        </>)}
      </main>
      <footer>Version {browser.runtime.getManifest().version} · Not made by or connected to LinkedIn</footer>
    </>
  );
}

render(PHONE ? <App /> : <Start />, document.getElementById('app')!);
