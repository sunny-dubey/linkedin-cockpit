/**
 * Hiding nearly everything makes LinkedIn load batch after batch to fill the gap, for as long as the page is open.
 * After this many hidden posts since you last did something, the search pauses: posts stay hidden but keep their
 * space, so LinkedIn stops loading until you ask for more. Only posts after the last one that fits need that space.
 */
export function createPacer(limit: number) {
  const places = new Map<string, 'gone' | 'space'>();
  const counted = new Set<string>(); // kept on a reset, or the posts already hidden would pause the search again
  let since = 0;
  let paused = false;
  return {
    paused: () => paused,
    /** How to hide this post. The answer stays the same for a post until `reset`. */
    place(id: string): 'gone' | 'space' {
      const known = places.get(id);
      if (known) return known;
      if (!counted.has(id)) since++;
      counted.add(id);
      if (since > limit) paused = true;
      const how = paused ? 'space' : 'gone';
      places.set(id, how);
      return how;
    },
    /** Takes back the space of a post. Only the end of the feed needs any, to keep LinkedIn from loading more. */
    close(id: string) { places.set(id, 'gone'); },
    /** Nothing further down can fit. */
    pause() { paused = true; },
    /** You scrolled or tapped, so someone is there. */
    active() { if (!paused) since = 0; },
    /** Closes the gaps, so LinkedIn loads more. */
    reset() {
      places.clear();
      since = 0;
      paused = false;
    },
  };
}

/**
 * How many posts to load before a refresh is due. LinkedIn's page takes about 150 MB plus 6 MB for every post, hidden or
 * not, and the browser stops a page that reaches its limit. Measured in December 2026: with a limit of 610 MB, at 77 posts.
 */
export const roomFor = (limitBytes: number | undefined) =>
  limitBytes ? Math.max(30, Math.round(((limitBytes / 1e6) * 0.7 - 150) / 6.2)) : 200;
