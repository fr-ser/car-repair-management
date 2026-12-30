import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import useDetailsRoute from '../useDetailsRoute';

function renderAt(url: string) {
  return renderHook(
    () => {
      const { pathname, search } = useLocation();
      return {
        ...useDetailsRoute('/orders', ['clientId']),
        url: pathname + search,
      };
    },
    {
      wrapper: ({ children }) => (
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/orders" element={children} />
            <Route path="/orders/:id" element={children} />
          </Routes>
        </MemoryRouter>
      ),
    },
  );
}

describe('useDetailsRoute', () => {
  it('keeps the page, the search and the filters while an entity is open', () => {
    const { result } = renderAt('/orders?page=3&search=a&clientId=5&other=1');

    act(() => void result.current.open(7));
    expect(result.current).toMatchObject({
      isOpen: true,
      selectedId: 7,
      url: '/orders/7?page=3&search=a&clientId=5',
    });

    act(() => void result.current.close());
    expect(result.current).toMatchObject({
      isOpen: false,
      url: '/orders?page=3&search=a&clientId=5',
    });
  });

  it('does not turn the first values of a new entity into filters of the list', () => {
    const { result } = renderAt('/orders/_new?clientId=5&search=a');
    expect(result.current).toMatchObject({
      isOpen: true,
      selectedId: undefined,
    });

    act(() => void result.current.onCreated(8));
    expect(result.current.url).toBe('/orders/8?search=a');

    act(() => void result.current.close());
    expect(result.current.url).toBe('/orders?search=a');
  });
});
