import { Translate as TranslateIcon } from '@mui/icons-material';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { LANGUAGES, LANGUAGE_NAMES, changeLanguage } from '@/src/i18n';
import { useLanguage } from '@/src/i18n/useLanguage';

/** Switches the language of the web interface; documents and emails stay German */
export function LanguageMenu() {
  const { t } = useTranslation();
  const language = useLanguage();
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);

  return (
    <>
      <Tooltip title={t('menu.language')}>
        <IconButton
          aria-label={t('menu.language')}
          size="small"
          onClick={(event) => setAnchor(event.currentTarget)}
          sx={{ ml: 1, color: 'text.disabled' }}
          data-testid="button-language"
        >
          <TranslateIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={anchor !== null}
        onClose={() => setAnchor(null)}
      >
        {LANGUAGES.map((option) => (
          <MenuItem
            key={option}
            lang={option}
            selected={option === language}
            onClick={() => {
              setAnchor(null);
              changeLanguage(option);
            }}
          >
            {LANGUAGE_NAMES[option]}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
