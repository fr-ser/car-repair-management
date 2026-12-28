import {
  Description as DescriptionIcon,
  Download as DownloadIcon,
} from '@mui/icons-material';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import TableCell from '@mui/material/TableCell';
import TableRow from '@mui/material/TableRow';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import DataTableCard, { DeleteRowButton } from '@/src/components/DataTableCard';
import StackedValue from '@/src/components/StackedValue';
import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useNotification from '@/src/hooks/notification/useNotification';
import useTableAction from '@/src/hooks/useTableAction';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendDocument } from '@/src/types/backend-contracts';
import { documentTypeLabel } from '@/src/utils/labels';
import { columnFrom } from '@/src/utils/responsiveColumns';
import { tableRowStyles } from '@/src/utils/tableStyles';

type DocumentsTableProps = {
  handleViewDocument: (documentId: number) => void;
};

export function DocumentsTable({ handleViewDocument }: DocumentsTableProps) {
  const { t } = useTranslation();
  const {
    items: documents,
    refetch,
    ...table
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
    table.handlers.onPageChange(event, newPage);
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedIds(new Set());
    table.handlers.onSearchChange(event);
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
    <DataTableCard
      table={{
        ...table,
        handlers: {
          ...table.handlers,
          onPageChange: handlePageChange,
          onSearchChange: handleSearchChange,
        },
      }}
      title={{ icon: <DescriptionIcon />, text: t('documents.title') }}
      searchPlaceholder={t('documents.search')}
      besideSearch={
        selectedIds.size > 0 && (
          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
            disabled={isDownloading}
            onClick={handleDownloadSelected}
            sx={{ whiteSpace: 'nowrap' }}
          >
            {t('documents.downloadSelected', { count: selectedIds.size })}
          </Button>
        )
      }
      belowSearch={
        selectedIds.size > 1 && (
          <Alert severity="info" sx={{ mb: 2 }}>
            {t('documents.bulkPdfHint')}
          </Alert>
        )
      }
      header={
        <>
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
          <TableCell sx={columnFrom('md')}>{t('documents.client')}</TableCell>
          <TableCell sx={columnFrom('md')}>{t('documents.car')}</TableCell>
          <TableCell>{/* actions */}</TableCell>
        </>
      }
    >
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
              <StackedValue columnFrom="md">{client}</StackedValue>
              <StackedValue columnFrom="md">{doc.carLicensePlate}</StackedValue>
            </TableCell>
            <TableCell sx={columnFrom('sm')}>
              {documentTypeLabel(doc.type, t)}
            </TableCell>
            <TableCell sx={{ whiteSpace: 'nowrap' }}>
              {doc.documentDate}
            </TableCell>
            <TableCell sx={columnFrom('md')}>{client}</TableCell>
            <TableCell sx={columnFrom('md')}>{doc.carLicensePlate}</TableCell>
            <TableCell>
              <DeleteRowButton
                onClick={() => handleDeleteDocument(doc)}
                testId={`button-document-delete-${doc.id}`}
              />
            </TableCell>
          </TableRow>
        );
      })}
    </DataTableCard>
  );
}
