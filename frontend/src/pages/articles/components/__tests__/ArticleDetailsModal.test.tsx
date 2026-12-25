import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ConfirmationProvider } from '@/src/hooks/confirmation/ConfirmationProvider';
import * as apiService from '@/src/services/backend-service';
import { BackendArticle } from '@/src/types/backend-contracts';

import ArticleDetailsModal from '../ArticleDetailsModal';

vi.mock('@/src/hooks/notification/useNotification', () => ({
  default: () => ({ showNotification: vi.fn() }),
}));
vi.mock('@/src/services/backend-service', () => ({
  createArticle: vi.fn(),
  updateArticle: vi.fn(),
}));

describe('ArticleDetailsModal', () => {
  it('marks the price as required and does not submit without it', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <ConfirmationProvider>
          <ArticleDetailsModal isOpen onClose={vi.fn()} />
        </ConfirmationProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByLabelText(/Preis \/ Einheit/)).toBeRequired();
    expect(screen.getByText('Preis / Einheit').parentElement).toHaveTextContent(
      '*',
    );
    fireEvent.change(screen.getByLabelText(/Artikel-Nr/), {
      target: { value: 'article-1' },
    });
    fireEvent.change(screen.getByLabelText(/Bezeichnung/), {
      target: { value: 'Article' },
    });
    fireEvent.click(screen.getByTestId('button-article-save'));

    await waitFor(() => {
      expect(screen.getByText('Pflichtfeld')).toBeInTheDocument();
    });
    expect(apiService.createArticle).not.toHaveBeenCalled();
  });
});

describe('ArticleDetailsModal editing', () => {
  it('keeps the article id fixed and sends an empty amount as null', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const article = {
      id: 'A/1',
      description: 'Oil',
      price: '10',
      amount: null,
      createdAt: '',
      updatedAt: '',
    } as unknown as BackendArticle;
    render(
      <QueryClientProvider client={queryClient}>
        <ConfirmationProvider>
          <ArticleDetailsModal
            selectedArticle={article}
            isOpen
            onClose={vi.fn()}
          />
        </ConfirmationProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByLabelText(/Artikel-Nr/)).toBeDisabled();
    fireEvent.click(screen.getByTestId('button-article-save'));

    await waitFor(() => {
      expect(apiService.updateArticle).toHaveBeenCalledWith('A/1', {
        description: 'Oil',
        price: '10',
        amount: null,
      });
    });
  });
});
