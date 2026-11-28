// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import { formatMoney } from '../../../src/data/money';
import { bankMovement, filedMonthChanges, groupDecisions } from '../../../src/domain';
import { loadProfile, resolvePriorityRules } from '../../../src/profile';
import { parseCents } from '../../../src/screens/handover/BeforeHandover';
import { fakeStorage, loadBooksOnce, savedAs } from '../../app/helpers';

// Decision 201: before you hand over, four checks beyond the questions.
const NORDLICHT = 'nordlicht';
const savedOf = (storage: ReturnType<typeof fakeStorage>): AppState => JSON.parse(storage.data[storageKey(NORDLICHT)]);

beforeEach(() => window.history.replaceState(null, '', '#/handover'));
afterEach(cleanup);

const open = async (role = 'finance_lead', extra: Partial<AppState> = {}) => {
  const storage = savedAs(NORDLICHT, { role, completed: [0, 1, 2, 3, 4], ...extra });
  render(<App load={loadBooksOnce} storage={storage} />);
  const block = within(await screen.findByRole('region', { name: 'Before you hand over' }));
  return { storage, block };
};
const row = (block: ReturnType<typeof within>, title: string) => block.getByRole('button', { name: new RegExp(`^${title}`) });

describe('reading amounts', () => {
  it('reads German and English amounts into cents', () => {
    expect(parseCents('24.929.183,08')).toBe(2492918308);
    expect(parseCents('24,929,183.08')).toBe(2492918308);
    expect(parseCents('1234,5')).toBe(123450);
    expect(parseCents('€ 1.000')).toBe(100000);
    expect(parseCents('abc')).toBeNull();
  });
});

describe('before you hand over', () => {
  it('starts with all four open, and says so', async () => {
    const { block } = await open();
    expect(block.getByText('0 of 4 done')).toBeTruthy();
    for (const title of ['Bank balance', 'VAT of filed months', 'Opening balances', 'Tax settings']) expect(row(block, title).textContent).toContain('Open');
  });

  it("compares the statement's movement with the books: the same is done, another says by how much", async () => {
    const books = await loadBooksOnce();
    const move = bankMovement(books)!;
    const plain = (cents: number) => formatMoney(cents, 'EUR', 'de-DE').replace(/\s?€/, '');
    const { storage, block } = await open();
    fireEvent.click(row(block, 'Bank balance'));
    fireEvent.click(block.getByRole('button', { name: 'Type the balances instead' }));
    fireEvent.change(block.getByLabelText(/, before$/), { target: { value: plain(100000) } });
    fireEvent.change(block.getByLabelText(/, after$/), { target: { value: plain(100000 + move.netCents + 1000) } });
    fireEvent.click(block.getByRole('button', { name: 'Compare' }));
    await waitFor(() => expect(savedOf(storage).handoverChecks.bank?.closingCents).toBe(100000 + move.netCents + 1000));
    expect(row(block, 'Bank balance').textContent).toContain('Differs');
    fireEvent.click(row(block, 'Bank balance'));
    expect(block.getByText(/differ by 10,00/)).toBeTruthy();
    fireEvent.change(block.getByLabelText(/, after$/), { target: { value: plain(100000 + move.netCents) } });
    fireEvent.click(block.getByRole('button', { name: 'Compare' }));
    await waitFor(() => expect(row(block, 'Bank balance').textContent).toContain('Done'));
  });

  it('lists the filed months an answer changes, and is done once looked at', async () => {
    const books = await loadBooksOnce();
    const groups = groupDecisions(books, resolvePriorityRules(loadProfile(NORDLICHT)));
    const country = groups.find((g) => g.decisionType === 'missing_country')!;
    const decisions = { [country.decisionIds[0]]: { option: 'DE', by: 'finance_lead', at: '2026-11-28T10:00:00.000Z' } };
    const expected = filedMonthChanges(books, decisions, '2026-09');
    const { storage, block } = await open('finance_lead', { decisions });
    fireEvent.click(row(block, 'VAT of filed months'));
    expect(expected.length).toBeGreaterThan(0);
    expect(block.getAllByRole('row').length).toBe(expected.length + 1);
    fireEvent.click(block.getByRole('button', { name: "I've looked at these" }));
    await waitFor(() => expect(savedOf(storage).handoverChecks.vat?.filedThrough).toBe('2026-09'));
    expect(row(block, 'VAT of filed months').textContent).toContain('Done');
  });

  it('confirms the opening balances, and checks the tax settings before saving them', async () => {
    const { storage, block } = await open();
    fireEvent.click(row(block, 'Opening balances'));
    fireEvent.click(block.getByRole('button', { name: 'They match' }));
    await waitFor(() => expect(savedOf(storage).handoverChecks.opening).toBeTruthy());
    fireEvent.click(row(block, 'Tax settings'));
    const save = () => block.getByRole('button', { name: 'These are right' }) as HTMLButtonElement;
    fireEvent.change(block.getByLabelText('Your VAT id'), { target: { value: 'DE12345' } });
    fireEvent.change(block.getByLabelText('Your tax number'), { target: { value: '143/123/45678' } });
    expect(save().disabled).toBe(true);
    fireEvent.change(block.getByLabelText('Your VAT id'), { target: { value: 'DE123456789' } });
    fireEvent.click(block.getByRole('radio', { name: 'Quarterly' }));
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    await waitFor(() => expect(savedOf(storage).handoverChecks.tax).toMatchObject({ vatId: 'DE123456789', filing: 'quarterly', basis: 'invoice' }));
    expect(block.getByText('2 of 4 done')).toBeTruthy();
  });

  it('connects the bank account (simulated): the statement balances are read, marked Demo, and the check is done (decision 204)', async () => {
    const books = await loadBooksOnce();
    const move = bankMovement(books)!;
    const { storage, block } = await open();
    fireEvent.click(row(block, 'Bank balance'));
    expect(block.getByText(/Demo: no bank is connected/)).toBeTruthy();
    fireEvent.click(block.getByRole('radio', { name: /^Statement file/ }));
    fireEvent.click(block.getByRole('button', { name: 'Connect and read the balances' }));
    await waitFor(() => expect(savedOf(storage).bankConnection).toMatchObject({ method: 'file' }));
    const bank = savedOf(storage).handoverChecks.bank!;
    expect(bank.closingCents - bank.openingCents).toBe(move.netCents);
    expect(row(block, 'Bank balance').textContent).toContain('Done');
    expect(block.getByText(/Read from your bank \(Statement file\)/)).toBeTruthy();
    expect(block.getAllByText('Demo').length).toBeGreaterThan(0);
  });

  it('prefills the tax settings from the old system, marked Demo, to confirm or correct (decision 204)', async () => {
    const { storage, block } = await open();
    fireEvent.click(row(block, 'Tax settings'));
    expect(block.getByText(/Read from your old system/)).toBeTruthy();
    const vatId = (block.getByLabelText('Your VAT id') as HTMLInputElement).value;
    expect(vatId).toMatch(/^DE\d{9}$/);
    fireEvent.click(block.getByRole('button', { name: 'These are right' }));
    await waitFor(() => expect(savedOf(storage).handoverChecks.tax?.vatId).toBe(vatId));
  });

  it('shows the tax advisor nothing to fill in', async () => {
    window.history.replaceState(null, '', '#/handover');
    render(<App load={loadBooksOnce} storage={savedAs(NORDLICHT, { role: 'tax_advisor', completed: [0, 1, 2, 4], signedOff: { by: 'finance_lead', at: '2026-11-28T10:00:00.000Z' } })} />);
    const block = within(await screen.findByRole('region', { name: 'Before you hand over' }));
    fireEvent.click(row(block, 'Tax settings'));
    expect(block.queryByLabelText('Your VAT id')).toBeNull();
  });
});

describe('a bank connected in the onboarding (decision 217)', () => {
  it('reads the balances with one click, no second connection', async () => {
    const books = await loadBooksOnce();
    const move = bankMovement(books)!;
    const { storage, block } = await open('finance_lead', { bankConnection: { method: 'online', by: 'finance_lead', at: '2026-11-28T10:00:00.000Z' } });
    fireEvent.click(row(block, 'Bank balance'));
    expect(block.getByText(/Your bank is connected/)).toBeTruthy();
    expect(block.queryByRole('radio', { name: /^Statement file/ })).toBeNull();
    fireEvent.click(block.getByRole('button', { name: 'Read the balances' }));
    await waitFor(() => expect(savedOf(storage).handoverChecks.bank).toBeTruthy());
    const bank = savedOf(storage).handoverChecks.bank!;
    expect(bank.closingCents - bank.openingCents).toBe(move.netCents);
    expect(row(block, 'Bank balance').textContent).toContain('Done');
  });
});
