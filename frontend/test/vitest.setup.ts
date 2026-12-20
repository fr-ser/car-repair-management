import '@testing-library/jest-dom/vitest';

import i18n, { DEFAULT_LANGUAGE } from '@/src/i18n';

// every test starts in the default language, whatever an earlier test switched to
beforeEach(async () => {
  localStorage.clear();
  await i18n.changeLanguage(DEFAULT_LANGUAGE);
});
