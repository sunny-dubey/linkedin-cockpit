import type { Settings } from './settings';

const DAY = 24 * 60;
/** The choices LinkedIn's search has for the date. The filter does the rest, such as the past 30 minutes. */
const DATES: [string, number][] = [['past-24h', DAY], ['past-week', 7 * DAY], ['past-month', 30 * DAY]];

/** LinkedIn's own search for posts that offer this role, newest first. */
export function searchUrl({ role, maxAgeMinutes }: Pick<Settings, 'role' | 'maxAgeMinutes'>): string {
  const params = new URLSearchParams({ keywords: `hiring ${role}`.replace(/\s+/g, ' ').trim(), sortBy: '"date_posted"' });
  const date = maxAgeMinutes === null ? undefined : DATES.find(([, minutes]) => maxAgeMinutes <= minutes);
  if (date) params.set('datePosted', `"${date[0]}"`);
  return `https://www.linkedin.com/search/results/content/?${params}`;
}
