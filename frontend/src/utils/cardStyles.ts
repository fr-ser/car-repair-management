/** Card header whose action button moves below the title when both do not fit on one line (e.g. on phones) */
export const wrappingCardHeaderStyles = {
  pb: 1,
  flexWrap: 'wrap',
  gap: 1,
  '& .MuiCardHeader-action': {
    m: 0,
    ml: 'auto',
    alignSelf: 'center',
    // lets several buttons wrap instead of leaving the card
    maxWidth: '100%',
  },
} as const;

/** Several action buttons of a `wrappingCardHeaderStyles` card header, which wrap on narrow screens */
export const cardHeaderButtonsStyles = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  gap: 1,
} as const;
