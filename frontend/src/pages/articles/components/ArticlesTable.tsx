import {
  AddBox as AddBoxIcon,
  Article as ArticleIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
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
import { useTranslation } from 'react-i18next';

import StackedValue from '@/src/components/StackedValue';
import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useNotification from '@/src/hooks/notification/useNotification';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendArticle } from '@/src/types/backend-contracts';
import { formatNumber } from '@/src/utils/numbers';
import { columnFrom, fitOnPhoneSx } from '@/src/utils/responsiveColumns';
import { tableRowStyles } from '@/src/utils/tableStyles';

type ArticlesTableProps = {
  handleEditArticle: (article: BackendArticle) => void;
  handleCreateArticle: () => void;
};

export default function ArticlesTable({
  handleCreateArticle,
  handleEditArticle,
}: ArticlesTableProps) {
  const { t } = useTranslation();
  const {
    items: articles,
    totalItems,
    isPending,
    page,
    rowsPerPage,
    searchTerm,
    refetch,
    handlers,
  } = useTableData<BackendArticle>('articles', (p, l, s) =>
    apiClient.fetchArticles(p, l, s),
  );

  const { confirm } = useConfirmation();
  const { showNotification } = useNotification();

  async function handleDeleteArticle(article: BackendArticle) {
    const isConfirmed = await confirm({
      title: t('articles.deleteTitle', { description: article.description }),
      message: `${t('articles.deleteMessage', { description: article.description })} ${t('common.irreversible')}`,
    });
    if (!isConfirmed) return;

    await apiClient.deleteArticle(article.id);
    showNotification({ message: t('articles.deleted') });
    await refetch();
  }

  return (
    <Grid sx={{ xs: 12, lg: 4 }}>
      <Card elevation={2}>
        <CardHeader
          title={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <ArticleIcon />
              <Typography variant="h6" component="h3" sx={{ fontWeight: 500 }}>
                {t('articles.title')}
              </Typography>
            </Box>
          }
          action={
            <Button
              variant="contained"
              color="secondary"
              startIcon={<AddBoxIcon />}
              size="small"
              onClick={handleCreateArticle}
              data-testid="button-article-create"
              sx={{ width: { xs: '100%', sm: 'auto' } }}
            >
              {t('articles.create')}
            </Button>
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
        <CardContent sx={{ pt: 0 }}>
          <TextField
            fullWidth
            placeholder={t('articles.search')}
            value={searchTerm}
            onChange={handlers.onSearchChange}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              },
            }}
            sx={{ mb: 2 }}
          />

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
                      <TableCell sx={columnFrom('md')}>
                        {t('articles.id')}
                      </TableCell>
                      <TableCell>{t('articles.description')}</TableCell>
                      <TableCell>{t('articles.price')}</TableCell>
                      <TableCell sx={columnFrom('sm')}>
                        {t('articles.amount')}
                      </TableCell>
                      <TableCell>
                        {/* placeholder for actions, e.g. delete */}
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {articles.map((article) => {
                      const amount =
                        article.amount != null
                          ? formatNumber(Number(article.amount))
                          : '–';
                      return (
                        <TableRow
                          key={article.id}
                          hover
                          style={{ cursor: 'pointer' }}
                          onClick={() => handleEditArticle(article)}
                          data-testid={`article-row-${article.id}`}
                          sx={tableRowStyles}
                        >
                          <TableCell
                            data-testid={`article-id-${article.id}`}
                            sx={columnFrom('md')}
                          >
                            {article.id}
                          </TableCell>
                          <TableCell>
                            <span
                              data-testid={`article-description-${article.id}`}
                            >
                              {article.description}
                            </span>
                            <StackedValue columnFrom="md">
                              {article.id}
                            </StackedValue>
                            <StackedValue
                              columnFrom="sm"
                              label={t('articles.amount')}
                            >
                              {amount}
                            </StackedValue>
                          </TableCell>
                          <TableCell>
                            {formatNumber(Number(article.price), {
                              currency: true,
                            })}
                          </TableCell>
                          <TableCell
                            data-testid={`article-amount-${article.id}`}
                            sx={columnFrom('sm')}
                          >
                            {amount}
                          </TableCell>
                          <TableCell>
                            <IconButton
                              className="deleteButton"
                              edge="end"
                              size="small"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleDeleteArticle(article);
                              }}
                              color="error"
                              data-testid={`button-article-delete-${article.id}`}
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
                onPageChange={handlers.onPageChange}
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
