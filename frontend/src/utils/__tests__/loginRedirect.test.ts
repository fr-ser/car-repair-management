import { describe, expect, it } from 'vitest';

import { isForwardedLogin, loginUrl, pageAfterLogin } from '../loginRedirect';

describe('loginUrl', () => {
  it('keeps the current page with its query and hash', () => {
    const url = loginUrl(
      {
        protocol: 'https:',
        hostname: 'example.com',
        pathname: '/orders/12',
        search: '?search=a&page=2',
        hash: '#top',
      },
      '',
    );

    expect(url).toBe(
      '/login?from=%2Forders%2F12%3Fsearch%3Da%26page%3D2%23top',
    );
    expect(pageAfterLogin(url.slice('/login'.length))).toBe(
      '/orders/12?search=a&page=2#top',
    );
  });

  it('keeps the page to return to when already on the login page', () => {
    expect(
      loginUrl(
        {
          protocol: 'https:',
          hostname: 'example.com',
          pathname: '/login',
          search: '?from=%2Fcars',
          hash: '',
        },
        '',
      ),
    ).toBe('/login?from=%2Fcars');
  });

  it.each([
    ['https://example.com', 'http://192.0.2.1/', true],
    ['http://example.com', 'http://192.0.2.1/', false],
    ['https://example.com', 'https://example.com/cars', false],
    ['https://example.com', '', false],
    ['http://192.0.2.1', 'http://192.0.2.1/login', false],
  ])(
    'on %s with the referrer "%s" tells the login page about forwarding: %s',
    (origin, referrer, expected) => {
      const url = loginUrl(new URL('/cars', origin), referrer);
      const search = url.slice('/login'.length);
      expect(isForwardedLogin(search)).toBe(expected);
      expect(pageAfterLogin(search)).toBe('/cars');
    },
  );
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
