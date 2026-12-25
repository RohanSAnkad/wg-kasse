import { describe, expect, it } from 'vitest';
import { csvField, expensesToCsv } from '../src/csv.js';

describe('csvField', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
  });

  it('defuses formula injection', () => {
    expect(csvField('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvField('-5')).toBe("'-5");
  });
});

describe('expensesToCsv', () => {
  it('writes a share column per member that sums to the amount', () => {
    const csv = expensesToCsv(
      [
        {
          spentOn: '2026-12-20',
          description: 'Käse, Brot',
          category: 'groceries',
          amountCents: 1000,
          paidBy: 'a',
          split: { kind: 'shares', shares: { a: 2, b: 1 } },
        },
      ],
      [
        { id: 'a', name: 'Anna' },
        { id: 'b', name: 'Ben' },
      ],
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual([
      'Date,Description,Category,Amount (EUR),Paid by,Share: Anna,Share: Ben',
      '2026-12-20,"Käse, Brot",groceries,10.00,Anna,6.67,3.33',
      '',
    ]);
  });
});
