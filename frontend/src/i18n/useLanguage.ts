import { useTranslation } from 'react-i18next';

import { type Language, currentLanguage } from './index';

/** The current language of the web interface; the component renders again when it changes */
export function useLanguage(): Language {
  // subscribes the component to language changes
  useTranslation();
  return currentLanguage();
}
