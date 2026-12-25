import { describe, expect, it } from 'vitest';
import { formatCents, parseAmount } from './money.js';

describe('parseAmount', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12,50', 1250],
    [' 0,99 ', 99],
    ['1 000,00', 100000],
  ])('parses %j as %i cents', (input, cents) => {
    expect(parseAmount(input)).toBe(cents);
  });

  it.each(['', 'abc', '1.234', '-5', '1,2,3'])('rejects %j', (input) => {
    expect(() => parseAmount(input)).toThrow(RangeError);
  });
});

describe('formatCents', () => {
  it('formats for English and German', () => {
    expect(formatCents(1250, 'en-GB')).toBe('€12.50');
    expect(formatCents(1250, 'de-DE')).toBe('12,50\u00a0€');
  });
});
