import { describe, expect, it } from 'vitest';

import { loginUrl, pageAfterLogin } from '../loginRedirect';

describe('loginUrl', () => {
  it('keeps the current page with its query and hash', () => {
    const url = loginUrl({
      pathname: '/orders/12',
      search: '?search=a&page=2',
      hash: '#top',
    });

    expect(url).toBe(
      '/login?from=%2Forders%2F12%3Fsearch%3Da%26page%3D2%23top',
    );
    expect(pageAfterLogin(url.slice('/login'.length))).toBe(
      '/orders/12?search=a&page=2#top',
    );
  });

  it('keeps the page to return to when already on the login page', () => {
    expect(
      loginUrl({ pathname: '/login', search: '?from=%2Fcars', hash: '' }),
    ).toBe('/login?from=%2Fcars');
  });
});

describe('pageAfterLogin', () => {
  it('opens the start page without a page to return to', () => {
    expect(pageAfterLogin('')).toBe('/');
  });

  it('never returns to the login page', () => {
    expect(pageAfterLogin('?from=/login?from=/cars')).toBe('/');
  });

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/.//evil.example',
    '/cars/..//evil.example',
    'javascript:alert(1)',
    'cars',
  ])('opens the start page instead of %j', (from) => {
    expect(pageAfterLogin(`?${new URLSearchParams({ from })}`)).toBe('/');
  });
});
