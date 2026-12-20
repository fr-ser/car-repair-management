import { createTheme } from '@mui/material/styles';
import type {} from '@mui/x-date-pickers/themeAugmentation';

import { type Language } from '@/src/i18n';
import { localeSettings } from '@/src/i18n/locale';

/** The theme of the app, with the texts of the MUI components in the language */
export function createAppTheme(language: Language) {
  const { mui, pickers } = localeSettings(language);
  return createTheme(
    {
      components: {
        MuiTextField: {
          defaultProps: { size: 'small' },
        },
        MuiOutlinedInput: {
          defaultProps: { size: 'small' },
        },
        MuiDatePicker: {
          defaultProps: {
            slotProps: { textField: { size: 'small' } },
          },
        },
      },
    },
    pickers,
    mui,
  );
}
