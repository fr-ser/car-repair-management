import { type Localization, deDE, enUS } from '@mui/material/locale';
import {
  deDE as pickersDeDE,
  enUS as pickersEnUS,
} from '@mui/x-date-pickers/locales';
import 'dayjs/locale/de';
import 'dayjs/locale/en-gb';

import { type Language, currentLanguage } from './index';

type LocaleSettings = {
  /** The locale of `Intl` formatters for dates and times */
  intl: string;
  /** The dayjs locale of the date pickers */
  dayjs: string;
  /** The texts of the MUI components (e.g. the table pagination) */
  mui: Localization;
  /** The texts of the MUI date pickers */
  pickers: typeof pickersDeDE;
};

// English uses British formats, so dates keep the day first, as in German
const LOCALE_SETTINGS: Record<Language, LocaleSettings> = {
  de: { intl: 'de-DE', dayjs: 'de', mui: deDE, pickers: pickersDeDE },
  en: { intl: 'en-GB', dayjs: 'en-gb', mui: enUS, pickers: pickersEnUS },
};

export function localeSettings(language: Language = currentLanguage()) {
  return LOCALE_SETTINGS[language];
}
