import type { Category, Expense } from '../api';
import { categoryColor } from '../colors';
import { intlLocale, useI18n } from '../i18n';
import { Money } from './Money';

/** What the WG spent in the current calendar month, by category. */
export function MonthCard({ expenses, now = new Date() }: { expenses: Expense[]; now?: Date }) {
  const { t, locale } = useI18n();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const totals = new Map<Category, number>();
  for (const e of expenses) {
    if (e.spentOn.startsWith(month)) {
      totals.set(e.category, (totals.get(e.category) ?? 0) + e.amountCents);
    }
  }
  if (totals.size === 0) return null;

  const rows = [...totals].sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((sum, [, cents]) => sum + cents, 0);
  const largest = rows[0]![1];
  const title = new Intl.DateTimeFormat(intlLocale[locale], { month: 'long' }).format(now);

  return (
    <section className="card month">
      <h2>{t('spentIn', { month: title })}</h2>
      <p className="figure">
        <Money cents={total} />
      </p>
      <ul>
        {rows.map(([category, cents]) => (
          <li key={category}>
            <span>{t(`category.${category}`)}</span>
            <Money cents={cents} />
            <span className="track" aria-hidden="true">
              <span
                style={{
                  width: `${(cents / largest) * 100}%`,
                  background: categoryColor[category],
                }}
              />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
