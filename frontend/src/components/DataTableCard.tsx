import {
  AddBox as AddBoxIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import * as React from 'react';

import IfPermitted from '@/src/components/IfPermitted';
import useTableData, { ROWS_PER_PAGE_OPTIONS } from '@/src/hooks/useTableData';
import { fitOnPhoneSx } from '@/src/utils/responsiveColumns';

type DataTableCardProps = {
  /** The result of `useTableData`, whose items are rendered as `children` */
  table: Omit<ReturnType<typeof useTableData>, 'items' | 'refetch'>;
  title?: { icon: React.ReactNode; text: string };
  /** Hidden from users who may not change the data */
  createButton?: { label: string; onClick: () => void; testId: string };
  searchPlaceholder: string;
  aboveSearch?: React.ReactNode;
  besideSearch?: React.ReactNode;
  belowSearch?: React.ReactNode;
  /** Uses the column widths of the header instead of following the content, so long texts share the room on phones */
  hasFixedLayout?: boolean;
  /**
   * The header cells: a column that does not fit on smaller screens is hidden with `columnFrom`
   * and its value shown with `StackedValue` below the main value of the row
   */
  header: React.ReactNode;
  /** The rows */
  children: React.ReactNode;
};

/** A card with a search field and a table with pages, as on all list pages */
export default function DataTableCard({
  table,
  title,
  createButton,
  searchPlaceholder,
  aboveSearch,
  besideSearch,
  belowSearch,
  hasFixedLayout,
  header,
  children,
}: DataTableCardProps) {
  return (
    <Card elevation={2}>
      {title && (
        <CardHeader
          title={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {title.icon}
              <Typography variant="h6" component="h3" sx={{ fontWeight: 500 }}>
                {title.text}
              </Typography>
            </Box>
          }
          action={
            createButton && (
              <IfPermitted permission="data:edit">
                <Button
                  variant="contained"
                  color="secondary"
                  startIcon={<AddBoxIcon />}
                  size="small"
                  onClick={createButton.onClick}
                  data-testid={createButton.testId}
                  sx={{ width: { xs: '100%', sm: 'auto' } }}
                >
                  {createButton.label}
                </Button>
              </IfPermitted>
            )
          }
          sx={{
            pb: 1,
            flexWrap: { xs: 'wrap', sm: 'nowrap' },
            '& .MuiCardHeader-action': {
              width: { xs: '100%', sm: 'auto' },
              mt: { xs: 0, sm: '-4px' },
              mr: { xs: 0, sm: '-8px' },
              mb: { xs: 0.5, sm: '-4px' },
            },
          }}
        />
      )}
      <CardContent sx={title && { pt: 0 }}>
        {aboveSearch}
        <Box sx={{ display: 'flex', gap: 2, mb: 2, alignItems: 'center' }}>
          <TextField
            fullWidth
            placeholder={searchPlaceholder}
            value={table.searchTerm}
            onChange={table.handlers.onSearchChange}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              },
            }}
          />
          {besideSearch}
        </Box>
        {belowSearch}

        {table.isPending ? (
          <Box sx={{ textAlign: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            <TableContainer component={Paper}>
              <Table
                sx={{
                  ...fitOnPhoneSx,
                  ...(hasFixedLayout && { tableLayout: 'fixed' }),
                }}
              >
                <TableHead>
                  <TableRow>{header}</TableRow>
                </TableHead>
                <TableBody>{children}</TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              rowsPerPageOptions={ROWS_PER_PAGE_OPTIONS}
              component="div"
              count={table.totalItems}
              rowsPerPage={table.rowsPerPage}
              page={table.page}
              onPageChange={table.handlers.onPageChange}
              onRowsPerPageChange={table.handlers.onRowsPerPageChange}
              sx={{
                '& .MuiTablePagination-selectLabel': {
                  display: { xs: 'none', sm: 'block' },
                },
                '& .MuiInputBase-root': {
                  display: { xs: 'none', sm: 'flex' },
                },
              }}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}

type DeleteRowButtonProps = { onClick: () => void; testId: string };

/** Deletes a row that opens its record on a click, which this click does not; hidden from users who may not delete */
export function DeleteRowButton({ onClick, testId }: DeleteRowButtonProps) {
  return (
    <IfPermitted permission="data:delete">
      <IconButton
        className="deleteButton"
        edge="end"
        size="small"
        onClick={(event) => {
          event.stopPropagation();
          onClick();
        }}
        color="error"
        data-testid={testId}
      >
        <DeleteIcon fontSize="small" />
      </IconButton>
    </IfPermitted>
  );
}
