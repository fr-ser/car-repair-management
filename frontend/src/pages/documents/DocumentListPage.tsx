import Box from '@mui/material/Box';
import { useNavigate } from 'react-router-dom';

import { DocumentsTable } from './components/DocumentsTable';

export default function DocumentListPage() {
  const navigate = useNavigate();

  const handleViewDocument = (documentId: number) => {
    navigate(`/documents/${documentId}`);
  };

  return (
    <Box>
      <DocumentsTable handleViewDocument={handleViewDocument} />
    </Box>
  );
}
