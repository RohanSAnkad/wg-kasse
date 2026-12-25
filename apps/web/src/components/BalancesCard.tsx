import { ArrowRight, PartyPopper } from 'lucide-react';
import type { Balances, Member, Transfer } from '../api';
import { useI18n } from '../i18n';
import { Avatar } from './Avatar';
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

  const largest = Math.max(1, ...data.balances.map((b) => Math.abs(b.balanceCents)));

  return (
    <section className="card balances-card">
      <h2>{t('balances')}</h2>
      <ul className="balances">
        {data.balances.map((b) => (
          <li
            key={b.userId}
            className={b.balanceCents > 0 ? 'pos' : b.balanceCents < 0 ? 'neg' : ''}
          >
            <Avatar members={members} id={b.userId} />
            <span className="who">{name(b.userId)}</span>
            <span className="what">
              {b.balanceCents === 0 ? (
                t('even')
              ) : (
                <>
                  {b.balanceCents > 0 ? t('owed') : t('owes')} <Money cents={b.balanceCents} />
                </>
              )}
            </span>
            <span className="scale" aria-hidden="true">
              <span style={{ width: `${(Math.abs(b.balanceCents) / largest) * 50}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <h3>{t('settleUp')}</h3>
      {data.transfers.length === 0 ? (
        <p className="all-even">
          <PartyPopper size={24} aria-hidden="true" />
          <span>{t('allSettled')}</span>
        </p>
      ) : (
        <ul className="transfers">
          {data.transfers.map((tr) => (
            <li key={`${tr.fromUser}-${tr.toUser}`}>
              <span className="pair" aria-hidden="true">
                <Avatar members={members} id={tr.fromUser} />
                <ArrowRight size={18} />
                <Avatar members={members} id={tr.toUser} />
              </span>
              <span className="who">
                {t('pays', { from: name(tr.fromUser), to: name(tr.toUser) })}{' '}
                <strong>
                  <Money cents={tr.amountCents} />
                </strong>
              </span>
              <button
                type="button"
                className="small-button"
                disabled={settling}
                onClick={() => onSettle(tr)}
              >
                {t('markPaid')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
