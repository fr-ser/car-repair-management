import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import de from './locales/de';
import en from './locales/en';

/** The languages that the web interface has texts for */
export const LANGUAGES = ['de', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** The language of the web interface; it cannot be chosen yet */
export const DEFAULT_LANGUAGE: Language = 'de';

function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language === value);
}

/** The current language of the web interface */
export function currentLanguage(): Language {
  return isLanguage(i18n.language) ? i18n.language : DEFAULT_LANGUAGE;
}

i18n.on('languageChanged', () => {
  document.documentElement.lang = currentLanguage();
  document.title = i18n.t('app.documentTitle');
});

i18n.use(initReactI18next).init({
  resources: { de: { translation: de }, en: { translation: en } },
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: LANGUAGES,
  // React escapes the values itself
  interpolation: { escapeValue: false },
  // the resources are bundled, so the texts are there on the first render
  initAsync: false,
});

export default i18n;
