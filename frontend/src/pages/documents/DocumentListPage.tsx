import Box from '@mui/material/Box';
import { useLocation, useNavigate } from 'react-router-dom';

import { DocumentsTable } from './components/DocumentsTable';

export default function DocumentListPage() {
  const navigate = useNavigate();
  const { search } = useLocation();

  const handleViewDocument = (documentId: number) => {
    // so that the document can lead back to the same page and search
    navigate(`/documents/${documentId}`, { state: { listParams: search } });
  };

  return (
    <Box>
      <DocumentsTable handleViewDocument={handleViewDocument} />
    </Box>
  );
}
