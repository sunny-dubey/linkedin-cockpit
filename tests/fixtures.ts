/** Posts drawn the way linkedin.com drew them in December 2026, with made-up people. */
export interface FakePost {
  id: string; name: string; text: string;
  degree?: string; headline?: string; page?: boolean; why?: string; age?: string; promoted?: string;
  reactions?: string; comments?: string; body?: string; comment?: string; suggestion?: boolean;
  /** Comments are turned off, so there is no button for them. */
  noComments?: boolean;
}
const Z = '\u200b';
export function card(p: FakePost): string {
  const id = `update-card-focus${p.id}FeedType_MAIN_FEED_RELEVANCE`;
  const wrap = (inside: string) => `<div data-lazy-mount-id="m${p.id}" style="display:contents"><div data-display-contents="true" style="display:contents"><div><div role="listitem" componentkey="${id}" id="p${p.id}" class="card"><h2><span>Feed post</span></h2>${inside}</div></div></div></div>`;
  const at = p.page ? `/company/${p.id}/` : `/in/${p.id}/`;
  if (p.suggestion) return wrap(`<p>Recommended for you</p><a href="${at}"><p>${p.name}</p><p>${p.headline}</p></a><button aria-label="Follow ${p.name}">Follow</button>`);
  return wrap(`
${p.why ? `<div><a href="/in/friend/"><figure></figure></a><p><a href="/in/friend/"><span>Asha</span></a> ${p.why}</p></div>` : ''}
<a href="${at}"><figure><img alt="" src="https://media.licdn.com/dms/image/v2/A/profile-displayphoto-shrink_100_100/0"></figure></a>
<a href="${at}"><div><p>${p.name}</p><p> ${p.page ? Z : `• ${p.degree ?? '2nd'}`}</p></div></a>
<p>${p.page ? '10,165 followers' : p.headline ?? 'Engineer'}</p>
<p>${p.promoted ?? `<span>${p.age ?? '5h'} • </span><svg id="earth-americas-outline-small"></svg>`}</p>
<p><span data-testid="expandable-text-box">${p.text}<button data-testid="expandable-text-button">… more</button></span></p>
${p.body ?? ''}
<div class="bar"><div><button aria-label="Reaction button state: no reaction"><svg id="thumbs-up-outline-feed-compact"></svg><span>${p.reactions ?? Z}</span></button><button aria-label="Open reactions menu"></button></div>
${p.noComments ? '' : `<button aria-label="Comment"><svg id="comment-outline-feed-compact"></svg><span>${p.comments ?? Z}</span></button>`}<button aria-label="Repost"><svg id="arrows-swap-outline-feed-compact"></svg><span>${Z}</span></button></div>
${p.comment ? `<div data-testid="x-commentList${p.id}"><a href="/in/other/"><p>Other Person</p></a><p>${p.comment}</p><a href="https://example.com/z">z</a><img src="https://media.licdn.com/dms/image/v2/A/feedshare-shrink_800/0"></div>` : ''}`);
}
const media = (kind: string) => `<img alt="" src="https://media.licdn.com/dms/image/v2/A/${kind}/0">`;
export const PICTURE = `<button>${media('feedshare-shrink_800')}</button>`;
export const BIG_PICTURE = `<button>${media('feedshare-image-high-res')}</button>`;
export const VIDEO = `<div><svg id="play-fill-large"></svg></div>`;
export const DOCUMENT = `<div>${media('feedshare-document-images_1280')}</div>`;
export const LINK = `<a href="https://example.com/a">${media('image-shrink_1280')}<p>A headline</p></a>`;
export const ARTICLE = `<a href="/pulse/long-read">${media('article-cover_image-shrink_600_2000')}<p>Long read</p></a>`;
export const JOB = '<a href="/jobs/view/1/"><p>Backend Engineer</p></a>';
export const EVENT = '<a href="/events/7/"><p>Meetup</p></a>';
/** As LinkedIn draws it: the author, headline and age of the post inside, and then its words as a link to it. */
export const repostBy = (headline: string, page = false) => `<a href="/${page ? 'company' : 'in'}/third/"><p>Third Person</p></a><a href="/${page ? 'company' : 'in'}/third/"><p>${page ? '' : '• 2nd'}</p></a><p>${headline}</p><p>8h • </p><a href="/feed/update/urn:li:share:1/"><p><span data-testid="expandable-text-box">The first post</span></p></a>`;
export const REPOST = '<a href="/in/third/"><p>Third Person</p><p> • 2nd</p></a><p>Writer</p><p>8h • </p><a href="/feed/update/urn:li:ugcPost:1/"><p>The first post</p></a>';

/** The results of a search for posts: the same cards, in a list of another name, with an empty row between them. More come when the last card is near, and not when it is not drawn. */
export const searchPage = (...page: Parameters<typeof feedPage>) => feedPage(...page)
  .replaceAll('<div data-lazy-mount-id="m', "<div style='height:8px'></div><div data-lazy-mount-id=\"m").replaceAll('<div data-lazy-mount-id=\\"m', "<div style='height:8px'></div><div data-lazy-mount-id=\\\"m")
  .replace('if(end.getBoundingClientRect().top<innerHeight*2)', 'const c=[...document.querySelectorAll(".card")].at(-1);if(c.getClientRects().length&&c.getBoundingClientRect().top<innerHeight*2)')
  .replace('.card{', '.card svg{display:none}.card{').replace('gap:4px', 'gap:0').replaceAll('mainFeed', 'lazy-column').replaceAll('FeedType_MAIN_FEED_RELEVANCE', 'FeedType_FLAGSHIP_SEARCH').replaceAll('display:contents', 'display:block')
  .replace(/<aside.*?<\/aside>/s, '').replace(/<div data-lazy-mount-id="s">.*?Start a post<\/p><\/div><\/div>/s, '<div></div>');

/** Scrolls inside `main` and loads more when its end comes near, like LinkedIn. */
/** `button`: ends with "Load more" instead, like LinkedIn in a narrow window. */
export const feedPage = (first: FakePost[], more: FakePost[][] = [], button = false) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Feed</title>
<style>body{margin:0}main{height:100vh;overflow-y:scroll}[data-testid=mainFeed]{display:flex;flex-direction:column;gap:4px}.card{min-height:220px;border:1px solid #ddd}</style></head><body>
<main id="workspace"><aside aria-label="Sidebar"><div id="feedIdentityModuleComponentRef" componentkey="feedIdentityModuleComponentRef" style="height:240px"><a href="https://www.linkedin.com/in/me/">Me</a></div></aside>
<section><div role="list" data-testid="mainFeed"><div data-lazy-mount-id="s"><div role="listitem"><div id="shareboxProfilePictureComponentRef"><a href="https://www.linkedin.com/in/me/">Me</a></div><p>Start a post</p></div></div>
${first.map(card).join('')}${button ? '<div id="end"><button type="button" onclick="load()">Load more</button></div>' : '<div id="end" style="height:1px"></div>'}</div></section></main>
<script>
window.loads=0; const more=${JSON.stringify(more.map((batch) => batch.map(card).join('')))}; const end=document.getElementById('end');
window.silent=false; function load(){if(!more.length||silent)return;loads++;const t=document.createElement('template');t.innerHTML=more.shift();end.before(t.content)}
${button ? '' : 'setInterval(()=>{ if(end.getBoundingClientRect().top<innerHeight*2)load() },60);'}
// Notes any post that should stay hidden but is drawn, frame by frame.
window.seen=new Set(); (function look(){for(const c of document.querySelectorAll('.card'))if(c.checkVisibility({visibilityProperty:true}))seen.add(c.id);requestAnimationFrame(look)})();
</script></body></html>`;
