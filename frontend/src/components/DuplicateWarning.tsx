import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';

import EntityLink from '@/src/components/EntityLink';

type DuplicateWarningProps = {
  message: string;
  duplicates: { href: string; label: string }[];
};

/** Tells the user that the entity they are entering may exist already; saving it stays possible */
export default function DuplicateWarning({
  message,
  duplicates,
}: DuplicateWarningProps) {
  if (duplicates.length === 0) return null;

  return (
    <Alert
      severity="warning"
      data-testid="duplicate-warning"
      // above the buttons of the dialog, so it is visible wherever the form is scrolled to
      sx={{ mx: 3, mb: 1, maxHeight: '30vh', overflowY: 'auto', flexShrink: 0 }}
    >
      {message}
      {duplicates.map(({ href, label }) => (
        <Box key={href} sx={{ overflowWrap: 'anywhere' }}>
          <EntityLink href={href}>{label}</EntityLink>
        </Box>
      ))}
    </Alert>
  );
}
