import dayjs from 'dayjs';

import i18n from '@/src/i18n';
import { localeSettings } from '@/src/i18n/locale';

// same range as the backend accepts, guards against typos like "0019" or "2222"
export const MIN_DATE = dayjs('1900-01-01');
export const MAX_DATE = dayjs('2100-12-31');

/** An ISO timestamp of the backend in German local time, e.g. "01.02.2026, 12:00" (in the format of the current language) */
export function formatDateTime(timestamp: string): string {
  return new Intl.DateTimeFormat(localeSettings().intl, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Berlin',
  }).format(new Date(timestamp));
}

/** The units of `formatDuration` and their seconds */
const DURATION_UNITS = [
  ['week', 7 * 24 * 60 * 60],
  ['day', 24 * 60 * 60],
  ['hour', 60 * 60],
  ['minute', 60],
  ['second', 1],
] as const;

/** A duration in the largest unit that needs no fraction, e.g. "1 Stunde" or "90 Minuten" (in the current language) */
export function formatDuration(seconds: number): string {
  const [unit, unitSeconds] =
    DURATION_UNITS.find(
      ([, size]) => seconds >= size && seconds % size === 0,
    ) ?? DURATION_UNITS[DURATION_UNITS.length - 1];
  return new Intl.NumberFormat(localeSettings().intl, {
    style: 'unit',
    unit,
    unitDisplay: 'long',
  }).format(seconds / unitSeconds);
}

/** How long before or after `now` (in milliseconds) the ISO timestamp is, e.g. "vor 3 Stunden" or "in 2 Stunden" (in the current language) */
export function formatRelativeTime(timestamp: string, now: number): string {
  const minutes = Math.round((new Date(timestamp).getTime() - now) / 60_000);
  if (minutes === 0) return i18n.t('dates.justNow');
  const relativeTimeFormat = new Intl.RelativeTimeFormat(localeSettings().intl);
  if (Math.abs(minutes) < 60) {
    return relativeTimeFormat.format(minutes, 'minute');
  }
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relativeTimeFormat.format(hours, 'hour');
  return relativeTimeFormat.format(Math.round(hours / 24), 'day');
}
