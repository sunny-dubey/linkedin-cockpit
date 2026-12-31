import type { Settings } from './settings';

const DAY = 24 * 60;
/** The choices LinkedIn's search has for the date. The filter does the rest, such as the past 30 minutes. */
const DATES: [string, number][] = [['past-24h', DAY], ['past-week', 7 * DAY], ['past-month', 30 * DAY]];

/**
 * LinkedIn's own search for posts with a LinkedIn job attached, newest first. Checked in December 2026: without the
 * attached job most results were spam, people looking for work, or jobs that name no employer.
 */
export function searchUrl({ role, maxAgeMinutes }: Pick<Settings, 'role' | 'maxAgeMinutes'>): string {
  const params = new URLSearchParams({ keywords: role.replace(/\s+/g, ' ').trim() || 'hiring', contentType: '"jobs"', sortBy: '"date_posted"' });
  const date = maxAgeMinutes === null ? undefined : DATES.find(([, minutes]) => maxAgeMinutes <= minutes);
  if (date) params.set('datePosted', `"${date[0]}"`);
  return `https://www.linkedin.com/search/results/content/?${params}`;
}
