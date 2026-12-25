import { formatCents } from '@wg-kasse/core';
import { intlLocale, useI18n } from '../i18n';

export function Money({ cents, signed = false }: { cents: number; signed?: boolean }) {
  const { locale } = useI18n();
  const text = formatCents(Math.abs(cents), intlLocale[locale]);
  const sign = signed && cents !== 0 ? (cents > 0 ? '+' : '−') : '';
  return <span className="money">{sign + text}</span>;
}
