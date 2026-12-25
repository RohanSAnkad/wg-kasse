import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Member } from '../api';
import { I18nProvider } from '../i18n';
import { AddExpenseForm } from './AddExpenseForm';
import { BalancesCard } from './BalancesCard';

const members: Member[] = [
  { id: 'a', name: 'Anna', role: 'admin' },
  { id: 'b', name: 'Ben', role: 'member' },
];

describe('BalancesCard', () => {
  it('shows balances and suggested transfers in German', () => {
    const onSettle = vi.fn();
    render(
      <I18nProvider locale="de">
        <BalancesCard
          meId="a"
          members={members}
          onSettle={onSettle}
          data={{
            balances: [
              { userId: 'a', balanceCents: 1250 },
              { userId: 'b', balanceCents: -1250 },
            ],
            transfers: [{ fromUser: 'b', toUser: 'a', amountCents: 1250 }],
          }}
        />
      </I18nProvider>,
    );
    expect(screen.getByText(/Ben zahlt an Anna \(du\)/)).toBeInTheDocument();
    expect(screen.getAllByText('12,50 €')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Als bezahlt markieren' }));
    expect(onSettle).toHaveBeenCalledWith({ fromUser: 'b', toUser: 'a', amountCents: 1250 });
  });
});

describe('AddExpenseForm', () => {
  const renderForm = (onSubmit = vi.fn().mockResolvedValue({})) => {
    render(
      <I18nProvider locale="en">
        <AddExpenseForm members={members} meId="a" onSubmit={onSubmit} />
      </I18nProvider>,
    );
    return onSubmit;
  };

  it('submits an equal split in cents, parsing a German decimal comma', async () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Toilet paper' } });
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '4,99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      description: 'Toilet paper',
      amountCents: 499,
      paidBy: 'a',
      split: { kind: 'equal', members: ['a', 'b'] },
    });
  });

  it('refuses an invalid amount or an empty split', async () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter an amount like 12,50');

    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '10' } });
    fireEvent.click(screen.getByLabelText('Anna'));
    fireEvent.click(screen.getByLabelText('Ben'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Pick at least one person');
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
