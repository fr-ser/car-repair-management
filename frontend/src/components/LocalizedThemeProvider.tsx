import { ThemeProvider } from '@mui/material/styles';
import { type ReactNode, useMemo } from 'react';

import { useLanguage } from '@/src/i18n/useLanguage';
import { createAppTheme } from '@/src/theme';

/** Provides the theme of the app, with the texts of the MUI components in the current language */
export function LocalizedThemeProvider({ children }: { children: ReactNode }) {
  const language = useLanguage();
  const theme = useMemo(() => createAppTheme(language), [language]);
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}
