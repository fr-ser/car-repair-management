/*
  Tables do not drop information on smaller screens, they only change the layout:
  a column that does not fit is hidden below a breakpoint (`columnFrom`), and there its value is shown
  as a line below the main value of the row instead (`StackedValue` with the same breakpoint).
*/

/** The screen size from which a column has room in the table */
export type ColumnBreakpoint = 'sm' | 'md';

/** The `sx` of the header and the cells of a column that only shows from the breakpoint on */
export function columnFrom(breakpoint: ColumnBreakpoint) {
  return { display: { xs: 'none', [breakpoint]: 'table-cell' } };
}

/**
 * The `sx` of a table that has to fit on a phone: there the cells get less padding,
 * and a long word is hyphenated where the browser knows German, or else broken, instead of widening the table beyond the screen.
 */
export const fitOnPhoneSx = {
  '& .MuiTableCell-root:not(.MuiTableCell-paddingCheckbox)': {
    px: { xs: 1, sm: 2 },
    overflowWrap: 'anywhere',
    hyphens: 'auto',
  },
};
