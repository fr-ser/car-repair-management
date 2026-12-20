import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';

/** Whether the screen is phone-sized, e.g. to show the detail dialogs full screen there */
export default function useIsSmallScreen() {
  const theme = useTheme();
  return useMediaQuery(theme.breakpoints.down('sm'));
}
