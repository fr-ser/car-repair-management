import { Box } from '@mui/material';

import useModalState from '@/src/hooks/useModalState';
import { BackendArticle } from '@/src/types/backend-contracts';

import ArticleDetailsModal from './components/ArticleDetailsModal';
import ArticlesTable from './components/ArticlesTable';

export default function ArticleListPage() {
  const { open, selected, handleOpen, handleCreate, handleClose } =
    useModalState<BackendArticle>();

  return (
    <Box>
      <ArticlesTable
        handleEditArticle={handleOpen}
        handleCreateArticle={handleCreate}
      />
      <ArticleDetailsModal
        selectedArticle={selected}
        isOpen={open}
        onClose={handleClose}
      />
    </Box>
  );
}
