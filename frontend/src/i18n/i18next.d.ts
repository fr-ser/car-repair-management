import 'i18next';

import de from './locales/de';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    // German is the reference: every key used in the code must exist there
    resources: { translation: typeof de };
  }
}
