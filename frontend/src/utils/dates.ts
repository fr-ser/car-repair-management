import dayjs from 'dayjs';

// same range as the backend accepts, guards against typos like "0019" or "2222"
export const MIN_DATE = dayjs('1900-01-01');
export const MAX_DATE = dayjs('2100-12-31');

const dateTimeFormat = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Berlin',
});
const relativeTimeFormat = new Intl.RelativeTimeFormat('de');

/** An ISO timestamp of the backend in German local time, e.g. "01.02.2026, 12:00" */
export function formatDateTime(timestamp: string): string {
  return dateTimeFormat.format(new Date(timestamp));
}

/** How long before or after `now` (in milliseconds) the ISO timestamp is, e.g. "vor 3 Stunden" or "in 2 Stunden" */
export function formatRelativeTime(timestamp: string, now: number): string {
  const minutes = Math.round((new Date(timestamp).getTime() - now) / 60_000);
  if (minutes === 0) return 'gerade eben';
  if (Math.abs(minutes) < 60) {
    return relativeTimeFormat.format(minutes, 'minute');
  }
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relativeTimeFormat.format(hours, 'hour');
  return relativeTimeFormat.format(Math.round(hours / 24), 'day');
}
