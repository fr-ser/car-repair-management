import {
  Delete as DeleteIcon,
  Description as DescriptionIcon,
  Download as DownloadIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import StackedValue from '@/src/components/StackedValue';
import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useNotification from '@/src/hooks/notification/useNotification';
import useTableAction from '@/src/hooks/useTableAction';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendDocument } from '@/src/types/backend-contracts';
import { documentTypeLabel } from '@/src/utils/labels';
import { columnFrom, fitOnPhoneSx } from '@/src/utils/responsiveColumns';
import { tableRowStyles } from '@/src/utils/tableStyles';

type DocumentsTableProps = {
  handleViewDocument: (documentId: number) => void;
};

export function DocumentsTable({ handleViewDocument }: DocumentsTableProps) {
  const { t } = useTranslation();
  const {
    items: documents,
    totalItems,
    isPending,
    page,
    rowsPerPage,
    searchTerm,
    refetch,
    handlers,
  } = useTableData<BackendDocument>('documents', (p, l, s) =>
    apiClient.fetchDocuments(p, l, s),
  );

  const { confirm } = useConfirmation();
  const { showNotification } = useNotification();
  const runTableAction = useTableAction(refetch);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [isDownloading, setIsDownloading] = useState(false);

  const handlePageChange = (event: unknown, newPage: number) => {
    setSelectedIds(new Set());
    handlers.onPageChange(event, newPage);
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedIds(new Set());
    handlers.onSearchChange(event);
  };

  const allOnPageSelected =
    documents.length > 0 && documents.every((doc) => selectedIds.has(doc.id));
  const someOnPageSelected =
    documents.some((doc) => selectedIds.has(doc.id)) && !allOnPageSelected;

  function handleSelectAll() {
    if (allOnPageSelected) {
      const updated = new Set(selectedIds);
      documents.forEach((doc) => updated.delete(doc.id));
      setSelectedIds(updated);
    } else {
      const updated = new Set(selectedIds);
      documents.forEach((doc) => updated.add(doc.id));
      setSelectedIds(updated);
    }
  }

  function handleToggleSelect(id: number) {
    const updated = new Set(selectedIds);
    if (updated.has(id)) {
      updated.delete(id);
    } else {
      updated.add(id);
    }
    setSelectedIds(updated);
  }

  async function handleDeleteDocument(doc: BackendDocument) {
    const isConfirmed = await confirm({
      title: t('documents.deleteTitle', { number: doc.documentNumber }),
      message: `${t('documents.deleteMessage', { number: doc.documentNumber })} ${t('common.irreversible')}`,
    });
    if (!isConfirmed) return;

    await runTableAction(() => apiClient.deleteDocument(doc.id), {
      done: t('documents.deleted'),
    });
  }

  async function handleDownloadSelected() {
    setIsDownloading(true);
    try {
      if (selectedIds.size === 1) {
        const document = documents.find((doc) => selectedIds.has(doc.id));
        if (!document) {
          throw new Error('Selected document is not available');
        }
        await apiClient.downloadDocumentPdf(document);
      } else {
        await apiClient.downloadDocumentsPdf([...selectedIds]);
      }
    } catch (error) {
      showNotification({
        message:
          error instanceof Error
            ? error.message
            : t('documents.pdfDownloadFailed'),
        level: 'error',
      });
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <Grid sx={{ xs: 12 }}>
      <Card elevation={2}>
        <CardHeader
          title={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <DescriptionIcon />
              <Typography variant="h6" component="h3" sx={{ fontWeight: 500 }}>
                {t('documents.title')}
              </Typography>
            </Box>
          }
          sx={{ pb: 1 }}
        />
        <CardContent sx={{ pt: 0 }}>
          <Box sx={{ display: 'flex', gap: 2, mb: 2, alignItems: 'center' }}>
            <TextField
              fullWidth
              placeholder={t('documents.search')}
              value={searchTerm}
              onChange={handleSearchChange}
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
            {selectedIds.size > 0 && (
              <Button
                variant="outlined"
                startIcon={<DownloadIcon />}
                disabled={isDownloading}
                onClick={handleDownloadSelected}
                sx={{ whiteSpace: 'nowrap' }}
              >
                {t('documents.downloadSelected', { count: selectedIds.size })}
              </Button>
            )}
          </Box>

          {selectedIds.size > 1 && (
            <Alert severity="info" sx={{ mb: 2 }}>
              {t('documents.bulkPdfHint')}
            </Alert>
          )}

          {isPending ? (
            <div style={{ textAlign: 'center', padding: '2rem' }}>
              <CircularProgress />
            </div>
          ) : (
            <Box>
              <TableContainer component={Paper}>
                {/* the columns that do not fit on smaller screens are shown below the main value there */}
                <Table sx={fitOnPhoneSx}>
                  <TableHead>
                    <TableRow>
                      <TableCell padding="checkbox">
                        <Checkbox
                          indeterminate={someOnPageSelected}
                          checked={allOnPageSelected}
                          onChange={handleSelectAll}
                        />
                      </TableCell>
                      <TableCell>{t('documents.number')}</TableCell>
                      <TableCell sx={columnFrom('sm')}>
                        {t('documents.typeLabel')}
                      </TableCell>
                      <TableCell>{t('documents.date')}</TableCell>
                      <TableCell sx={columnFrom('md')}>
                        {t('documents.client')}
                      </TableCell>
                      <TableCell sx={columnFrom('md')}>
                        {t('documents.car')}
                      </TableCell>
                      <TableCell>{/* actions */}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {documents.map((doc) => {
                      const client = [
                        doc.clientCompany,
                        doc.clientFirstName,
                        doc.clientLastName,
                      ]
                        .filter(Boolean)
                        .join(' ');
                      return (
                        <TableRow
                          key={doc.id}
                          hover
                          style={{ cursor: 'pointer' }}
                          onClick={() => handleViewDocument(doc.id)}
                          data-testid={`document-row-${doc.id}`}
                          sx={tableRowStyles}
                        >
                          <TableCell padding="checkbox">
                            <Checkbox
                              checked={selectedIds.has(doc.id)}
                              onClick={(event) => event.stopPropagation()}
                              onChange={() => handleToggleSelect(doc.id)}
                            />
                          </TableCell>
                          <TableCell>
                            {doc.documentNumber}
                            <StackedValue columnFrom="sm">
                              {documentTypeLabel(doc.type, t)}
                            </StackedValue>
                            <StackedValue columnFrom="md">
                              {client}
                            </StackedValue>
                            <StackedValue columnFrom="md">
                              {doc.carLicensePlate}
                            </StackedValue>
                          </TableCell>
                          <TableCell sx={columnFrom('sm')}>
                            {documentTypeLabel(doc.type, t)}
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {doc.documentDate}
                          </TableCell>
                          <TableCell sx={columnFrom('md')}>{client}</TableCell>
                          <TableCell sx={columnFrom('md')}>
                            {doc.carLicensePlate}
                          </TableCell>
                          <TableCell>
                            <IconButton
                              className="deleteButton"
                              edge="end"
                              size="small"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleDeleteDocument(doc);
                              }}
                              color="error"
                              data-testid={`button-document-delete-${doc.id}`}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                rowsPerPageOptions={[3, 10, 25, 100]}
                component="div"
                count={totalItems}
                rowsPerPage={rowsPerPage}
                page={page}
                onPageChange={handlePageChange}
                onRowsPerPageChange={handlers.onRowsPerPageChange}
                sx={{
                  '& .MuiTablePagination-selectLabel': {
                    display: { xs: 'none', sm: 'block' },
                  },
                  '& .MuiInputBase-root': {
                    display: { xs: 'none', sm: 'flex' },
                  },
                }}
              />
            </Box>
          )}
        </CardContent>
      </Card>
    </Grid>
  );
}
