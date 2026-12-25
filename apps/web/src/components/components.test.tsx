import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Expense, Member } from '../api';
import { I18nProvider } from '../i18n';
import { ExpenseForm } from './ExpenseForm';
import { BalancesCard } from './BalancesCard';
import { House } from './House';
import { MonthCard } from './MonthCard';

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

describe('ExpenseForm', () => {
  const renderForm = (onSubmit = vi.fn().mockResolvedValue({})) => {
    render(
      <I18nProvider locale="en">
        <ExpenseForm members={members} meId="a" onSubmit={onSubmit} />
      </I18nProvider>,
    );
    return onSubmit;
  };

  it('submits an equal split in cents, parsing a German decimal comma', async () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Toilet paper' } });
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: '4,99' } });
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
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter an amount like 12,50');

    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Anna' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ben' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Pick at least one person');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('splits by exact amounts and refuses amounts that do not add up', async () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Pizza' } });
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: '30' } });
    fireEvent.click(screen.getByLabelText('Exact amounts'));
    fireEvent.change(screen.getByLabelText('Anna Amount'), { target: { value: '18' } });
    fireEvent.change(screen.getByLabelText('Ben Amount'), { target: { value: '10' } });
    expect(screen.getByText('€2.00 left to assign')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('must add up');

    fireEvent.change(screen.getByLabelText('Ben Amount'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]![0].split).toEqual({
      kind: 'exact',
      amounts: { a: 1800, b: 1200 },
    });
  });

  it('splits by shares', async () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Rent' } });
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: '900' } });
    fireEvent.click(screen.getByLabelText('By shares'));
    fireEvent.change(screen.getByLabelText('Anna By shares'), { target: { value: '2' } });
    expect(screen.getByText('€600.00')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]![0].split).toEqual({ kind: 'shares', shares: { a: 2, b: 1 } });
  });

  it('prefills when editing', () => {
    render(
      <I18nProvider locale="en">
        <ExpenseForm
          members={members}
          meId="a"
          onSubmit={vi.fn()}
          onCancel={vi.fn()}
          initial={{
            id: 'e1',
            description: 'Wine',
            amountCents: 1250,
            paidBy: 'b',
            category: 'other',
            spentOn: '2026-12-24',
            split: { kind: 'exact', amounts: { a: 1250 } },
          }}
        />
      </I18nProvider>,
    );
    expect(screen.getByRole('heading')).toHaveTextContent('Edit expense');
    expect(screen.getByLabelText('Description')).toHaveValue('Wine');
    expect(screen.getByLabelText(/^Amount/)).toHaveValue('12,50');
    expect(screen.getByLabelText('Anna Amount')).toHaveValue('12,50');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('includes a flatmate who joins while the form is open', async () => {
    const onSubmit = vi.fn().mockResolvedValue({});
    const { rerender } = render(
      <I18nProvider locale="en">
        <ExpenseForm members={members.slice(0, 1)} meId="a" onSubmit={onSubmit} />
      </I18nProvider>,
    );
    rerender(
      <I18nProvider locale="en">
        <ExpenseForm members={members} meId="a" onSubmit={onSubmit} />
      </I18nProvider>,
    );
    expect(screen.getByRole('checkbox', { name: 'Ben' })).toBeChecked();
  });
});

describe('MonthCard', () => {
  const expense = (
    amountCents: number,
    category: Expense['category'],
    spentOn: string,
  ): Expense => ({
    id: `${category}-${spentOn}`,
    description: 'x',
    amountCents,
    paidBy: 'a',
    category,
    spentOn,
    split: { kind: 'equal', members: ['a', 'b'] },
  });
  const now = new Date(2026, 11, 25);

  it('adds up the current month by category, largest first', () => {
    render(
      <I18nProvider locale="de">
        <MonthCard
          now={now}
          expenses={[
            expense(1000, 'household', '2026-12-24'),
            expense(2000, 'groceries', '2026-12-01'),
            expense(550, 'groceries', '2026-12-02'),
            expense(9900, 'rent', '2026-11-30'),
          ]}
        />
      </I18nProvider>,
    );
    expect(screen.getByRole('heading')).toHaveTextContent('Ausgegeben im Dezember');
    expect(screen.getByText('35,50 €')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Lebensmittel25,50'),
      expect.stringContaining('Haushalt10,00'),
    ]);
  });

  it('stays hidden when nothing was spent this month', () => {
    const { container } = render(
      <I18nProvider locale="en">
        <MonthCard now={now} expenses={[expense(9900, 'rent', '2026-11-30')]} />
      </I18nProvider>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('House', () => {
  it('turns the light off for flatmates who owe money and closes empty flats', () => {
    const { container } = render(
      <House
        residents={[
          { id: 'a', name: 'Anna', color: 'pink', lit: true },
          { id: 'b', name: 'Ben', color: 'blue', lit: false },
        ]}
      />,
    );
    expect(container.querySelectorAll('.window.lit')).toHaveLength(1);
    expect(container.querySelectorAll('.window.dark')).toHaveLength(1);
    expect(container.querySelectorAll('.window.shut')).toHaveLength(4);
  });
});
