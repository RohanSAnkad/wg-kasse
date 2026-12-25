import type { Balances, Member, Transfer } from '../api';
import { useI18n } from '../i18n';
import { Money } from './Money';

interface Props {
  data: Balances;
  members: Member[];
  meId: string;
  onSettle: (transfer: Transfer) => void;
  settling?: boolean;
}

export function BalancesCard({ data, members, meId, onSettle, settling }: Props) {
  const { t } = useI18n();
  const name = (id: string) => {
    const member = members.find((m) => m.id === id)?.name ?? '?';
    return id === meId ? `${member} (${t('you')})` : member;
  };

  return (
    <section className="card">
      <h2>{t('balances')}</h2>
      <ul className="balances">
        {data.balances.map((b) => (
          <li
            key={b.userId}
            className={b.balanceCents > 0 ? 'pos' : b.balanceCents < 0 ? 'neg' : ''}
          >
            <span>{name(b.userId)}</span>
            <span>
              {b.balanceCents === 0 ? (
                t('even')
              ) : (
                <>
                  {b.balanceCents > 0 ? t('owed') : t('owes')} <Money cents={b.balanceCents} />
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      <h3>{t('settleUp')}</h3>
      {data.transfers.length === 0 ? (
        <p className="muted">{t('allSettled')}</p>
      ) : (
        <ul className="transfers">
          {data.transfers.map((tr) => (
            <li key={`${tr.fromUser}-${tr.toUser}`}>
              <span>
                {t('pays', { from: name(tr.fromUser), to: name(tr.toUser) })}{' '}
                <strong>
                  <Money cents={tr.amountCents} />
                </strong>
              </span>
              <button type="button" disabled={settling} onClick={() => onSettle(tr)}>
                {t('markPaid')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
