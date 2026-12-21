import {
  ArrowDownward as ArrowDownwardIcon,
  ArrowUpward as ArrowUpwardIcon,
  Delete as DeleteIcon,
  Inventory as InventoryIcon,
} from '@mui/icons-material';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { useTranslation } from 'react-i18next';

import DecimalTextField from '@/src/components/DecimalTextField';
import useDebounce from '@/src/hooks/useDebounce';
import * as apiService from '@/src/services/backend-service';
import { BackendArticle } from '@/src/types/backend-contracts';
import { PositionFormRow } from '@/src/types/orders';
import { formatNumber } from '@/src/utils/numbers';

type OrderPositionsEditorProps = {
  positions: PositionFormRow[];
  onAddHeading: () => void;
  onAddItem: () => void;
  onUpdate: (
    index: number,
    field: keyof PositionFormRow,
    value: string,
  ) => void;
  onMove: (index: number, direction: 'up' | 'down') => void;
  onRemove: (index: number) => void;
};

const rowSx = {
  mb: 1,
  border: '1px solid',
  borderColor: 'divider',
  borderRadius: 1,
  p: 1,
  gap: 1,
  // top-aligned, so a multi-line description or heading grows downwards without moving the other fields
  alignItems: 'start',
} as const;

// as high as a small text field, so the buttons stay centered on its first line
const buttonBoxSx = {
  display: 'flex',
  alignItems: 'center',
  height: 40,
} as const;

type MoveButtonsProps = {
  index: number;
  onMove: (index: number, direction: 'up' | 'down') => void;
  isFirst: boolean;
  isLast: boolean;
  gridArea?: string;
};

function MoveButtons({
  index,
  onMove,
  isFirst,
  isLast,
  gridArea,
}: MoveButtonsProps) {
  return (
    <Box sx={{ ...buttonBoxSx, gridArea }}>
      <IconButton
        size="small"
        onClick={() => onMove(index, 'up')}
        disabled={isFirst}
      >
        <ArrowUpwardIcon fontSize="small" />
      </IconButton>
      <IconButton
        size="small"
        onClick={() => onMove(index, 'down')}
        disabled={isLast}
      >
        <ArrowDownwardIcon fontSize="small" />
      </IconButton>
    </Box>
  );
}

type RemoveButtonProps = {
  index: number;
  onRemove: (index: number) => void;
  gridArea?: string;
};

function RemoveButton({ index, onRemove, gridArea }: RemoveButtonProps) {
  return (
    <Box sx={{ ...buttonBoxSx, gridArea }}>
      <IconButton size="small" color="error" onClick={() => onRemove(index)}>
        <DeleteIcon fontSize="small" />
      </IconButton>
    </Box>
  );
}

// an item with content that adds nothing to the total, e.g. a quantity of 0: often a typo
function isItemWithoutValue(pos: PositionFormRow): boolean {
  const hasContent =
    pos.articleId.value.trim() !== '' || pos.description.value.trim() !== '';
  return pos.type === 'item' && hasContent && pos.netSum === 0;
}

type ItemRowProps = {
  pos: PositionFormRow;
  index: number;
  onUpdate: (
    index: number,
    field: keyof PositionFormRow,
    value: string,
  ) => void;
  onMove: (index: number, direction: 'up' | 'down') => void;
  onRemove: (index: number) => void;
  isFirst: boolean;
  isLast: boolean;
};

function ItemRow({
  pos,
  index,
  onUpdate,
  onMove,
  onRemove,
  isFirst,
  isLast,
}: ItemRowProps) {
  const { t } = useTranslation();
  const [articleSearch, setArticleSearch] = React.useState('');
  const [articleInputValue, setArticleInputValue] = React.useState(
    pos.articleId.value,
  );
  const debouncedSearch = useDebounce(articleSearch, 300);
  const withoutValue = isItemWithoutValue(pos);

  const { data: articlesData } = useQuery({
    queryKey: ['articles', { search: debouncedSearch }],
    queryFn: () => apiService.fetchArticles(0, 50, debouncedSearch),
  });

  const articleOptions = React.useMemo(
    () => articlesData?.data ?? [],
    [articlesData],
  );

  const selectedArticle = pos.articleId.value
    ? (articleOptions.find((a) => a.id === pos.articleId.value) ?? null)
    : null;

  const handleArticleChange = (
    _: React.SyntheticEvent,
    value: BackendArticle | string | null,
  ) => {
    if (value && typeof value === 'object') {
      onUpdate(index, 'articleId', value.id);
      onUpdate(index, 'description', value.description);
      onUpdate(index, 'pricePerUnit', formatNumber(Number(value.price)));
      setArticleInputValue(value.id);
    } else if (typeof value === 'string') {
      onUpdate(index, 'articleId', value);
      setArticleInputValue(value);
    } else {
      onUpdate(index, 'articleId', '');
    }
  };

  return (
    <Box
      data-testid={`position-item-${index}`}
      data-without-value={withoutValue || undefined}
      sx={{
        ...rowSx,
        ...(withoutValue && { borderColor: 'warning.main' }),
        display: 'grid',
        // phones and tablets: the description gets a full row, the numbers share two rows
        gridTemplateColumns: {
          xs: 'auto minmax(0, 1fr) minmax(0, 1fr) auto',
          md: 'auto 180px minmax(0, 1fr) 120px 90px 90px 120px auto',
        },
        gridTemplateAreas: {
          xs: `
            "move article article remove"
            "description description description description"
            "price price amount amount"
            "discount discount net net"
          `,
          md: '"move article description price amount discount net remove"',
        },
      }}
    >
      <MoveButtons
        index={index}
        onMove={onMove}
        isFirst={isFirst}
        isLast={isLast}
        gridArea="move"
      />
      <Autocomplete
        freeSolo
        sx={{ gridArea: 'article', minWidth: 0 }}
        options={articleOptions}
        getOptionLabel={(option) =>
          typeof option === 'string'
            ? option
            : `${option.id} – ${option.description}`
        }
        renderOption={({ key: _key, ...optionProps }, option) => (
          <li
            key={typeof option === 'string' ? option : option.id}
            {...optionProps}
          >
            <Box>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 'bold',
                }}
              >
                {typeof option === 'string' ? option : option.id}
              </Typography>
              {typeof option !== 'string' && (
                <Typography
                  variant="caption"
                  sx={{
                    color: 'text.secondary',
                  }}
                >
                  {option.description}
                </Typography>
              )}
            </Box>
          </li>
        )}
        value={selectedArticle}
        onChange={handleArticleChange}
        inputValue={articleInputValue}
        onInputChange={(_, value, reason) => {
          if (reason === 'reset') return;
          setArticleInputValue(value);
          if (reason === 'input') {
            setArticleSearch(value);
          } else if (reason === 'clear') {
            setArticleSearch('');
            onUpdate(index, 'articleId', '');
          }
        }}
        filterOptions={(x) => x}
        slotProps={{ popper: { style: { minWidth: 320 } } }}
        renderInput={(params) => (
          <TextField
            {...params}
            label={t('orders.positions.article')}
            size="small"
            error={!!pos.articleId.errorMessage}
            helperText={pos.articleId.errorMessage}
            onBlur={() => {
              onUpdate(index, 'articleId', articleInputValue);
            }}
            slotProps={{
              ...params.slotProps,
              htmlInput: {
                ...params.slotProps.htmlInput,
                'data-testid': `position-article-${index}`,
              },
              input: {
                ...params.slotProps.input,
                startAdornment: pos.articleId.value ? (
                  <InputAdornment position="start">
                    <Tooltip
                      title={
                        selectedArticle
                          ? t('orders.positions.stockArticle')
                          : t('orders.positions.noStockArticle')
                      }
                    >
                      <span style={{ display: 'flex' }}>
                        <InventoryIcon
                          fontSize="small"
                          color={selectedArticle ? 'success' : 'disabled'}
                        />
                      </span>
                    </Tooltip>
                  </InputAdornment>
                ) : undefined,
              },
            }}
          />
        )}
      />
      <TextField
        label={t('orders.positions.description')}
        size="small"
        multiline
        minRows={1}
        value={pos.description.value}
        onChange={(e) => onUpdate(index, 'description', e.target.value)}
        error={!!pos.description.errorMessage}
        helperText={pos.description.errorMessage}
        sx={{ gridArea: 'description' }}
        slotProps={{
          htmlInput: { 'data-testid': `position-description-${index}` },
        }}
      />
      <Box sx={{ gridArea: 'price' }}>
        <DecimalTextField
          id={`pricePerUnit-${index}`}
          label={t('orders.positions.pricePerUnit')}
          value={pos.pricePerUnit.value}
          onChange={(value) => onUpdate(index, 'pricePerUnit', value)}
          error={pos.pricePerUnit.errorMessage}
        />
      </Box>
      <Box sx={{ gridArea: 'amount' }}>
        <DecimalTextField
          id={`amount-${index}`}
          label={t('orders.positions.amount')}
          value={pos.amount.value}
          onChange={(value) => onUpdate(index, 'amount', value)}
          error={pos.amount.errorMessage}
        />
      </Box>
      <Box sx={{ gridArea: 'discount' }}>
        <DecimalTextField
          id={`discount-${index}`}
          label={t('orders.positions.discount')}
          value={pos.discount.value}
          onChange={(value) => onUpdate(index, 'discount', value)}
          error={pos.discount.errorMessage}
        />
      </Box>
      <TextField
        label={t('orders.positions.net')}
        size="small"
        value={
          pos.netSum != null ? formatNumber(pos.netSum, { currency: true }) : ''
        }
        disabled
        helperText={
          withoutValue ? t('orders.positions.withoutValue') : undefined
        }
        sx={{ gridArea: 'net' }}
        slotProps={{
          // the field is disabled, whose grey would otherwise override the warning color
          formHelperText: {
            sx: { '&, &.Mui-disabled': { color: 'warning.main' } },
          },
        }}
      />
      <RemoveButton index={index} onRemove={onRemove} gridArea="remove" />
    </Box>
  );
}

type HeadingRowProps = {
  pos: PositionFormRow;
  index: number;
  onUpdate: (
    index: number,
    field: keyof PositionFormRow,
    value: string,
  ) => void;
  onMove: (index: number, direction: 'up' | 'down') => void;
  onRemove: (index: number) => void;
  isFirst: boolean;
  isLast: boolean;
};

function HeadingRow({
  pos,
  index,
  onUpdate,
  onMove,
  onRemove,
  isFirst,
  isLast,
}: HeadingRowProps) {
  const { t } = useTranslation();
  return (
    <Box sx={{ ...rowSx, display: 'flex' }}>
      <MoveButtons
        index={index}
        onMove={onMove}
        isFirst={isFirst}
        isLast={isLast}
      />
      <TextField
        label={t('orders.positions.heading')}
        size="small"
        multiline
        minRows={1}
        sx={{ flexGrow: 1, minWidth: 0 }}
        value={pos.text.value}
        onChange={(e) => onUpdate(index, 'text', e.target.value)}
        error={!!pos.text.errorMessage}
        helperText={pos.text.errorMessage}
        slotProps={{
          htmlInput: { 'data-testid': `position-text-${index}` },
        }}
      />
      <RemoveButton index={index} onRemove={onRemove} />
    </Box>
  );
}

export default function OrderPositionsEditor({
  positions,
  onAddHeading,
  onAddItem,
  onUpdate,
  onMove,
  onRemove,
}: OrderPositionsEditorProps) {
  const { t } = useTranslation();
  return (
    <Box>
      {positions.map((pos, index) =>
        pos.type === 'heading' ? (
          <HeadingRow
            key={pos.id}
            pos={pos}
            index={index}
            onUpdate={onUpdate}
            onMove={onMove}
            onRemove={onRemove}
            isFirst={index === 0}
            isLast={index === positions.length - 1}
          />
        ) : (
          <ItemRow
            key={pos.id}
            pos={pos}
            index={index}
            onUpdate={onUpdate}
            onMove={onMove}
            onRemove={onRemove}
            isFirst={index === 0}
            isLast={index === positions.length - 1}
          />
        ),
      )}
      <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
        <Button size="small" variant="outlined" onClick={onAddHeading}>
          {t('orders.positions.addHeading')}
        </Button>
        <Button size="small" variant="outlined" onClick={onAddItem}>
          {t('orders.positions.addItem')}
        </Button>
      </Box>
    </Box>
  );
}
