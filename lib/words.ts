/** Looks for whole words, the way people write them. */

/** Splits "recruiter, talent acquisition" into its parts. */
export const wordList = (text: string) => text.split(/[,\n]/).map((w) => w.trim()).filter(Boolean);

/** Bold or wide letters from other alphabets, common in headlines, become plain ones. So do curly quotes. */
export const plain = (text: string) => text.normalize('NFKC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

const matchers = new Map<string, RegExp | null>();
/** Finds any of the words, whole and in any case, also as a plural. "recruit*" finds every word that starts that way. */
function matcher(words: string): RegExp | null {
  const known = matchers.get(words);
  if (known !== undefined) return known;
  const parts = wordList(plain(words)).map((word) => {
    const open = word.endsWith('*');
    const body = word.replace(/\*+$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    return body && body + (open ? '' : 's?(?![\\p{L}\\p{M}\\p{N}])');
  }).filter(Boolean);
  const found = parts.length ? new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${parts.join('|')})`, 'iu') : null;
  if (matchers.size > 50) matchers.clear();
  matchers.set(words, found);
  return found;
}
export const hasAny = (text: string, words: string) => matcher(words)?.test(plain(text)) ?? false;

/** A word as it stands inside a pattern. */
export const literal = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
