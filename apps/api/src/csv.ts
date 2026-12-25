import { splitAmount, type Split } from '@wg-kasse/core';

interface ExpenseRow {
  spentOn: string;
  description: string;
  category: string;
  amountCents: number;
  paidBy: string;
  split: Split;
}

/** Quotes a field when needed and defuses spreadsheet formulas (CSV injection). */
export function csvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const euros = (cents: number) => (cents / 100).toFixed(2);

/**
 * One row per expense, with a column per member holding that member's share, so the file
 * opens in Excel or LibreOffice and the share columns sum to the amount column.
 */
export function expensesToCsv(rows: ExpenseRow[], members: { id: string; name: string }[]): string {
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? id;
  const header = [
    'Date',
    'Description',
    'Category',
    'Amount (EUR)',
    'Paid by',
    ...members.map((m) => `Share: ${m.name}`),
  ];
  const lines = rows.map((row) => {
    const shares = splitAmount(row.amountCents, row.split);
    return [
      row.spentOn,
      row.description,
      row.category,
      euros(row.amountCents),
      name(row.paidBy),
      ...members.map((m) => euros(shares.get(m.id) ?? 0)),
    ];
  });
  // BOM so Excel opens UTF-8 (umlauts) correctly.
  return (
    '\uFEFF' + [header, ...lines].map((cols) => cols.map(csvField).join(',')).join('\r\n') + '\r\n'
  );
}
