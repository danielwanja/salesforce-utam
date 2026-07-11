import { describe, expect, it } from 'vitest';
import { frontdoorUrl } from './org.js';

const connection = {
  accessToken: '00Dxx!token',
  instanceUrl: 'https://example.my.salesforce.com',
  username: 'user@example.com',
  orgId: '00D000000000001',
};

describe('frontdoorUrl', () => {
  it('builds a frontdoor URL with the session id', () => {
    const url = new URL(frontdoorUrl(connection));
    expect(url.pathname).toBe('/secur/frontdoor.jsp');
    expect(url.searchParams.get('sid')).toBe('00Dxx!token');
    expect(url.searchParams.get('retURL')).toBeNull();
  });

  it('appends the start URL as retURL', () => {
    const url = new URL(frontdoorUrl(connection, '/lightning/o/Account/list'));
    expect(url.searchParams.get('retURL')).toBe('/lightning/o/Account/list');
  });
});
