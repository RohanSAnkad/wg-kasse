/** Amounts are always integer cents, so no floating-point error can creep into balances. */
export type Cents = number;

export function assertCents(value: number, label = 'amount'): asserts value is Cents {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a whole number of cents, got ${value}`);
  }
}

/** Parses user input such as "12,50", "12.5" or "12" into cents. */
export function parseAmount(input: string): Cents {
  const normalized = input.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new RangeError(`"${input}" is not a valid amount`);
  }
  const [euros = '0', fraction = ''] = normalized.split('.');
  return Number(euros) * 100 + Number(fraction.padEnd(2, '0'));
}

/** Formats cents for display, e.g. formatCents(1250, 'de-DE') → "12,50 €". */
export function formatCents(cents: Cents, locale = 'en-GB', currency = 'EUR'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100);
}
