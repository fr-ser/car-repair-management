import { Article as ArticleIcon } from '@mui/icons-material';
import TableCell from '@mui/material/TableCell';
import TableRow from '@mui/material/TableRow';
import { useTranslation } from 'react-i18next';

import DataTableCard, { DeleteRowButton } from '@/src/components/DataTableCard';
import StackedValue from '@/src/components/StackedValue';
import useConfirmation from '@/src/hooks/confirmation/useConfirmation';
import useTableAction from '@/src/hooks/useTableAction';
import useTableData from '@/src/hooks/useTableData';
import * as apiClient from '@/src/services/backend-service';
import { BackendArticle } from '@/src/types/backend-contracts';
import { formatNumber } from '@/src/utils/numbers';
import { columnFrom } from '@/src/utils/responsiveColumns';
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
    refetch,
    ...table
  } = useTableData<BackendArticle>('articles', (p, l, s) =>
    apiClient.fetchArticles(p, l, s),
  );

  const { confirm } = useConfirmation();
  const runTableAction = useTableAction(refetch);

  async function handleDeleteArticle(article: BackendArticle) {
    const isConfirmed = await confirm({
      title: t('articles.deleteTitle', { description: article.description }),
      message: `${t('articles.deleteMessage', { description: article.description })} ${t('common.irreversible')}`,
    });
    if (!isConfirmed) return;

    await runTableAction(() => apiClient.deleteArticle(article.id), {
      done: t('articles.deleted'),
    });
  }

  return (
    <DataTableCard
      table={table}
      title={{ icon: <ArticleIcon />, text: t('articles.title') }}
      createButton={{
        label: t('articles.create'),
        onClick: handleCreateArticle,
        testId: 'button-article-create',
      }}
      searchPlaceholder={t('articles.search')}
      header={
        <>
          <TableCell sx={columnFrom('md')}>{t('articles.id')}</TableCell>
          <TableCell>{t('articles.description')}</TableCell>
          <TableCell>{t('articles.price')}</TableCell>
          <TableCell sx={columnFrom('sm')}>{t('articles.amount')}</TableCell>
          <TableCell>{/* placeholder for actions, e.g. delete */}</TableCell>
        </>
      }
    >
      {articles.map((article) => {
        const amount =
          article.amount != null ? formatNumber(Number(article.amount)) : '–';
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
              <span data-testid={`article-description-${article.id}`}>
                {article.description}
              </span>
              <StackedValue columnFrom="md">{article.id}</StackedValue>
              <StackedValue columnFrom="sm" label={t('articles.amount')}>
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
              <DeleteRowButton
                onClick={() => handleDeleteArticle(article)}
                testId={`button-article-delete-${article.id}`}
              />
            </TableCell>
          </TableRow>
        );
      })}
    </DataTableCard>
  );
}
