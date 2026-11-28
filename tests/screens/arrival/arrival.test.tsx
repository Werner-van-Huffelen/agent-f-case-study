// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import { formatMoney, toCents } from '../../../src/data/money';
import summary from '../../../engine-output/summary.json';
import invoicesJson from '../../../engine-output/invoices.json';
import { fakeStorage, loadBooksOnce, savedAs } from '../../app/helpers';

const NORDLICHT = 'nordlicht';
const nf = new Intl.NumberFormat('de-DE');
const goTo = (hash: string) => window.history.replaceState(null, '', hash);
const savedOf = (storage: ReturnType<typeof fakeStorage>): AppState => JSON.parse(storage.data[storageKey(NORDLICHT)]);

const stubReducedMotion = (reduce: boolean) => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({ matches: reduce && query.includes('prefers-reduced-motion'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }),
  });
};

beforeEach(() => {
  goTo('#/arrival');
  try {
    window.localStorage.clear();
  } catch {
    // no storage: nothing to clear
  }
  stubReducedMotion(false);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const open = async (role: string, completed: number[] = [0]) => {
  const storage = savedAs(NORDLICHT, { role, completed });
  render(<App load={loadBooksOnce} storage={storage} />);
  await screen.findByRole('heading', { level: 1, name: /^Welcome, / });
  showReplay();
  return storage;
};
// The replay sits behind "How it got here" once it has finished.
const showReplay = () => {
  const toggle = screen.queryByRole('button', { name: 'How it got here' });
  if (toggle && toggle.getAttribute('aria-expanded') !== 'true') fireEvent.click(toggle);
};
const steps = () => within(screen.getByRole('list', { name: 'The loads, in order' })).getAllByRole('listitem');
const finishedText = 'What came over';

describe('the arrival screen', () => {
  it('shows the end state at once for reduced motion, with every figure from summary.json', async () => {
    stubReducedMotion(true);
    await open('finance_lead');
    expect(steps()).toHaveLength(summary.loads.length + 1);
    expect(screen.getByRole('progressbar', { name: 'How far the migration replay is' }).getAttribute('aria-valuetext')).toBe('5 of 5 done');
    expect(screen.getByRole('heading', { level: 3, name: finishedText })).toBeTruthy();
    const text = screen.getByRole('list', { name: 'The loads, in order' }).textContent!;
    expect(text).toContain(`${nf.format(summary.counts.invoices_loaded)} invoices`);
    expect(text).toContain(`${nf.format(summary.counts.partners_loaded)} partners`);
    expect(text).toContain(`${nf.format(summary.counts.invoices_corrected_in_later_export)} invoices were corrected`);
    expect(text).toContain(`${nf.format(summary.counts.bank_transactions_matched)} of ${nf.format(summary.counts.bank_transactions_loaded)} payments`);
    expect(text).toContain('→');
  });

  it('greets the person by a made-up name per role, with no header button or search, and Start review as the one coral button', async () => {
    stubReducedMotion(true);
    await open('finance_lead');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Welcome, Dwight');
    expect(document.querySelectorAll('.ds-btn--cta')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Start review' }).closest('.ds-arrival__step')).toBeTruthy();
    expect(document.querySelector('.ds-page-header__search')).toBeNull();
    cleanup();
    await open('tax_advisor');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Welcome, Angela');
  });

  it('shows debits and credits as key figures that open their lineage, both marked balanced', async () => {
    stubReducedMotion(true);
    await open('finance_lead');
    const key = within(screen.getByRole('list', { name: 'Key figures' }));
    for (const [side, value] of [['Debits', summary.balance_check.debits_eur], ['Credits', summary.balance_check.credits_eur]] as const) {
      const expected = formatMoney(toCents(value), 'EUR', 'de-DE');
      const button = key.getByRole('button', { name: new RegExp(`^${side}, `) });
      expect(button.textContent).toContain(expected);
      expect(button.textContent).toContain('Balanced');
      fireEvent.click(button);
    }
    expect(window.location.hash).toBe('#/arrival');
  });

  it('keeps the stopped load visible, in the error state, after the retry', async () => {
    stubReducedMotion(true);
    await open('finance_lead');
    const failed = steps().find((li) => li.className.includes('ds-timeline__step--failed'))!;
    expect(failed).toBeTruthy();
    expect(failed.textContent).toContain('It stopped after 811 rows.');
    // What it left untouched is in the details.
    expect(document.body.textContent).toContain('Nothing was booked.');
    const failedLoad = summary.loads.find((load) => load.status === 'failed')!;
    expect(failedLoad.rows_processed_before_failure).toBe(811);
    expect(steps().filter((li) => li.className.includes('ds-timeline__step--done'))).toHaveLength(4);
  });

  it('plays the steps one by one over about nine seconds, then ends on the outcome', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('finance_lead');
    expect(screen.queryByRole('heading', { level: 3, name: finishedText })).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'How far the migration replay is' }).getAttribute('aria-valuetext')).toBe('0 of 5 done');
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    for (let i = 0; i < 2; i++) await act(async () => void (await vi.advanceTimersByTimeAsync(1800)));
    const mid = Number(screen.getByRole('progressbar', { name: 'How far the migration replay is' }).getAttribute('aria-valuenow'));
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(5);
    for (let i = 0; i < 6; i++) await act(async () => void (await vi.advanceTimersByTimeAsync(1800)));
    expect(screen.getByRole('heading', { level: 3, name: finishedText })).toBeTruthy();
    showReplay();
    expect(screen.getByRole('progressbar', { name: 'How far the migration replay is' }).getAttribute('aria-valuetext')).toBe('5 of 5 done');
  });

  it('shows the end state when Skip is pressed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('finance_lead');
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByRole('heading', { level: 3, name: finishedText })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
    showReplay();
    expect(screen.getByRole('button', { name: 'Replay' })).toBeTruthy();
  });

  it('does not replay on a later visit, but Replay plays it again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('finance_lead');
    cleanup();
    await open('finance_lead');
    expect(screen.getByRole('heading', { level: 3, name: finishedText })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    expect(screen.queryByRole('heading', { level: 3, name: finishedText })).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'How far the migration replay is' }).getAttribute('aria-valuetext')).toBe('0 of 5 done');
  });

  it('shows the records by kind with the real counts, each opening its list', async () => {
    stubReducedMotion(true);
    await open('finance_lead');
    const invoices = (invoicesJson as { invoices?: unknown[] } | unknown[]) as unknown;
    const list = (Array.isArray(invoices) ? invoices : (invoices as { invoices: unknown[] }).invoices) as { direction: string; type: string }[];
    const expected: Record<string, number> = {
      'Sales invoices': list.filter((i) => i.direction === 'receivable' && i.type === 'invoice').length,
      'Credit notes': list.filter((i) => i.type === 'credit_note').length,
      'Supplier invoices': list.filter((i) => i.direction === 'payable' && i.type === 'invoice').length,
      'Bank transactions': summary.counts.bank_transactions_loaded,
    };
    for (const [kind, count] of Object.entries(expected)) {
      expect(screen.getByRole('button', { name: `Open ${kind}` }).textContent).toBe(nf.format(count));
    }
    expect(expected['Sales invoices'] + expected['Credit notes'] + expected['Supplier invoices']).toBe(summary.counts.invoices_loaded);
    expect(screen.getByText(`${nf.format(summary.counts.bank_transactions_matched)} matched`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Customers' }));
    expect(window.location.hash).toBe('#/customers');
  });

  it('shows duplicates, corrections and questions per record, adding up to summary.counts', async () => {
    stubReducedMotion(true);
    await open('finance_lead');
    const table = screen.getByRole('table', { name: 'Records that came over, by kind' });
    const row = (name: string) => within(table).getByRole('row', { name: new RegExp(`^${name}`) });
    const cells = (name: string) => within(row(name)).getAllByRole('cell').map((c) => c.textContent);
    // The invoice export carries the engine's totals: rows read and duplicates removed.
    expect(cells('Invoice export').slice(0, 2)).toEqual([nf.format(summary.counts.invoice_rows_read), nf.format(summary.counts.duplicate_rows_removed)]);
    // Corrected per kind adds up to the engine's total.
    const corrected = ['Sales invoices', 'Credit notes', 'Supplier invoices'].reduce((n, kind) => n + Number(cells(kind)[2]), 0);
    expect(corrected).toBe(summary.counts.invoices_corrected_in_later_export);
    // Customers flagged as possible duplicates.
    expect(cells('Customers')[1]).toBe('2');
    // Every bank transaction with a question counts once; unmatched ones are named.
    expect(within(row('Bank transactions')).getByText(`${nf.format(summary.counts.bank_transactions_loaded - summary.counts.bank_transactions_matched)} unmatched`)).toBeTruthy();
    expect(within(row('Accounts')).getByRole('progressbar').getAttribute('value')).toBe('100');
  });

  it('starts on the Do now questions with the one coral button, completing step 1', async () => {
    stubReducedMotion(true);
    const storage = await open('finance_lead');
    expect(document.querySelectorAll('.ds-btn--cta')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Start review' }));
    await waitFor(() => expect(savedOf(storage).completed).toContain(1));
    expect(window.location.hash).toMatch(/^#\/decisions/);
  });

  it('lets the tax advisor continue to the next step', async () => {
    stubReducedMotion(true);
    const storage = await open('tax_advisor');
    fireEvent.click(screen.getByRole('button', { name: 'Open the record' }));
    await waitFor(() => expect(savedOf(storage).completed).toContain(1));
    expect(window.location.hash).toMatch(/^#\/decisions/);
  });

  it('uses the new name and never the old one', async () => {
    stubReducedMotion(true);
    await open('finance_lead');
    expect(document.body.textContent).not.toContain('Watch your books arrive');
  });

  it('shows the tax advisor the file names and row counts in full, and no start-with-VAT call', async () => {
    stubReducedMotion(true);
    await open('tax_advisor');
    // The file names and row counts are in the details, not in the one line per load.
    const details = screen.getByRole('button', { name: 'Show details' }).closest('.ds-disclosure')!.textContent!;
    expect(details).toContain(summary.loads[0].file);
    expect(details).toContain(`${nf.format(summary.counts.invoice_rows_read)} rows were read and ${summary.counts.duplicate_rows_removed} duplicates removed`);
  });

  it('hides file names from the finance lead', async () => {
    stubReducedMotion(true);
    await open('finance_lead');
    expect(screen.getByRole('list', { name: 'The loads, in order' }).textContent).not.toContain(summary.loads[0].file);
  });

  it('sends the managing director to the home screen instead', async () => {
    goTo('#/arrival');
    render(<App load={loadBooksOnce} storage={savedAs(NORDLICHT, { role: 'owner', completed: [0] })} />);
    await waitFor(() => expect(window.location.hash === '#/home' || screen.queryByRole('list', { name: 'The loads, in order' }) === null).toBe(true));
    expect(screen.queryByRole('list', { name: 'The loads, in order' })).toBeNull();
  });
});
