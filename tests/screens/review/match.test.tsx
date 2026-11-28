// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import { takeReviewIntroDue } from '../../../src/screens/review/intro';
import { likelyPartners, looseName } from '../../../src/domain';
import { loadBooksOnce, savedAs } from '../../app/helpers';

// Decision 165: matching the payments the engine couldn't place, side by side, and leaving the rest open in one go.
const NORDLICHT = 'nordlicht';
const savedOf = (storage: ReturnType<typeof savedAs>): AppState => JSON.parse(storage.data[storageKey(NORDLICHT)]);

beforeEach(() => {
  takeReviewIntroDue();
  window.history.replaceState(null, '', '#/decisions');
});
afterEach(cleanup);

const open = async () => {
  const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2] });
  render(<App load={loadBooksOnce} storage={storage} />);
  await screen.findByRole('heading', { level: 1, name: 'To review' });
  return storage;
};
const view = () => within(screen.getByRole('region', { name: 'Match payments' }));

describe('loose names', () => {
  it('drops legal forms, case and punctuation', () => {
    expect(looseName('Weber Systeme GmbH')).toBe(looseName('WEBER-SYSTEME'));
    expect(looseName('Müller Bau e.K.')).toBe('müllerbau');
  });

  it('finds a partner from a bank counterparty that names them loosely', async () => {
    const books = await loadBooksOnce();
    const partner = books.partners[0];
    expect(likelyPartners(books, partner.name.toUpperCase())).toContain(partner.id);
    expect(likelyPartners(books, 'zz')).toEqual([]);
  });
});

describe('matching payments side by side', () => {
  it('is offered above the review with the number of payments to match', async () => {
    await open();
    expect(screen.getByText('33 payments need matching')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Match payments' }));
    expect(view().getByRole('radio', { name: 'Payments in (25)' })).toBeTruthy();
    expect(view().getByRole('radio', { name: 'Refunds (8)' })).toBeTruthy();
  });

  it('records a match with the invoice as its value, moves on, and undoes it', async () => {
    const storage = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Match payments' }));
    const first = view().getAllByRole('option')[0];
    expect(first.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(view().getAllByRole('button', { name: /^Match with / })[0]);
    await waitFor(() => expect(Object.values(savedOf(storage).decisions).filter((d) => d.option === 'assign_invoice')).toHaveLength(1));
    const record = Object.values(savedOf(storage).decisions)[0];
    expect(record.value).toMatch(/^RE-/);
    expect(within(first).getByText(`Matched to ${record.value}`)).toBeTruthy();
    expect(view().getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true');
    // The invoice used is not offered again.
    expect(view().queryByRole('button', { name: `Match with ${record.value}` })).toBeNull();
    fireEvent.click(first);
    fireEvent.click(view().getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(Object.keys(savedOf(storage).decisions)).toHaveLength(0));
  });

  it('leaves the rest open in one go, after a confirmation', async () => {
    const storage = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Match payments' }));
    fireEvent.click(view().getByRole('button', { name: 'Leave the other 25 open' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Leave 25 payments open?' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Leave 25 open' }));
    await waitFor(() => expect(Object.values(savedOf(storage).decisions).filter((d) => d.option === 'leave_open')).toHaveLength(25));
    expect(document.querySelector('.ds-match__progress')!.textContent).toContain('0 to go');
  });

  it('matches refunds to credit notes, without a bulk answer (refunds have no "leave open")', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Match payments' }));
    fireEvent.click(view().getByRole('radio', { name: 'Refunds (8)' }));
    expect(view().getByText('Refund out')).toBeTruthy();
    expect(view().queryByRole('button', { name: /^Leave the other/ })).toBeNull();
    expect(view().getByText("Refunds you don't place stay as questions in the review.")).toBeTruthy();
  });

  it('searches every open invoice by number', async () => {
    const books = await loadBooksOnce();
    const target = books.invoices.find((i) => i.direction === 'receivable' && i.type === 'invoice' && Number(i.payment.open.amount) > 0)!;
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Match payments' }));
    fireEvent.change(view().getByRole('textbox', { name: 'Search by number or name' }), { target: { value: target.id } });
    expect(view().getByRole('button', { name: `Match with ${target.id}` })).toBeTruthy();
  });
});
