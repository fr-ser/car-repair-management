/** Card header whose action button moves below the title when both do not fit on one line (e.g. on phones) */
export const wrappingCardHeaderStyles = {
  pb: 1,
  flexWrap: 'wrap',
  gap: 1,
  '& .MuiCardHeader-action': { m: 0, ml: 'auto', alignSelf: 'center' },
} as const;
