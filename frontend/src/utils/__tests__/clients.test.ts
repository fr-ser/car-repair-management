import { describe, expect, it } from 'vitest';

import { clientListLabel, clientOptionLabel } from '../clients';

const person = { clientNumber: 'K1', firstName: 'Alex', lastName: 'Smith' };
const company = { clientNumber: 'K2', company: 'Sample Company' };

describe('client labels', () => {
  it('show the name of a person', () => {
    expect(clientListLabel(person)).toBe('K1 – Alex Smith');
    expect(clientOptionLabel(person)).toBe('K1 – Alex Smith');
  });

  it('show the company of a client without a name', () => {
    expect(clientListLabel(company)).toBe('K2 – Sample Company');
    expect(clientOptionLabel(company)).toBe('K2 – Sample Company');
  });

  it('show the company next to the name only in lists', () => {
    const both = { ...person, company: 'Sample Company' };
    expect(clientListLabel(both)).toBe('K1 – Alex Smith (Sample Company)');
    expect(clientOptionLabel(both)).toBe('K1 – Alex Smith');
  });
});
