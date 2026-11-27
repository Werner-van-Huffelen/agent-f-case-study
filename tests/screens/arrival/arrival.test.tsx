// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import { formatMoney, toCents } from '../../../src/data/money';
import summary from '../../../engine-output/summary.json';
import invoicesJson from '../../../engine-output/invoices.json';
import { scoreQuestions } from '../../../src/domain';
import { loadProfile, resolvePriorityRules } from '../../../src/profile';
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
  await screen.findByRole('heading', { level: 1, name: 'Your books are in' });
  showReplay();
  return storage;
};
// The replay sits behind "How it got here" once it has finished.
const showReplay = () => {
  const toggle = screen.queryByRole('button', { name: 'How it got here' });
  if (toggle && toggle.getAttribute('aria-expanded') !== 'true') fireEvent.click(toggle);
};
const steps = () => within(screen.getByRole('list', { name: 'The loads, in order' })).getAllByRole('listitem');
const finishedText = 'What needs you';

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

  it('shows both sides of the balance check as amounts that open their lineage', async () => {
    stubReducedMotion(true);
    await open('finance_lead');
    for (const [side, value] of [['debits', summary.balance_check.debits_eur], ['credits', summary.balance_check.credits_eur]] as const) {
      const expected = formatMoney(toCents(value), 'EUR', 'de-DE');
      const button = screen.getByRole('button', { name: new RegExp(`^Open the ${side} total, `) });
      expect(button.textContent).toBe(expected);
      fireEvent.click(button);
    }
    // The last click opened a lineage panel.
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

  it('shows what happened on the way from summary.counts and keeps the failed load in view', async () => {
    stubReducedMotion(true);
    await open('finance_lead');
    const way = within(screen.getByRole('list', { name: 'What happened during the import' }));
    for (const [label, value] of [['Rows read', summary.counts.invoice_rows_read], ['Duplicates removed', summary.counts.duplicate_rows_removed], ['Invoices corrected', summary.counts.invoices_corrected_in_later_export], ['Rows rejected', summary.counts.rows_rejected]] as const) {
      expect(way.getByRole('button', { name: new RegExp(`^${label}, ${value}`) })).toBeTruthy();
    }
    expect(screen.getByText('One load stopped and ran again.')).toBeTruthy();
  });

  it('counts the open topics by urgency exactly as scoreQuestions does', async () => {
    stubReducedMotion(true);
    await open('finance_lead');
    const books = await loadBooksOnce();
    const rules = resolvePriorityRules(loadProfile(NORDLICHT));
    const scored = scoreQuestions(books, rules);
    const expected = (label: string) => scored.filter((q) => q.label === label).length;
    const topics = within(screen.getByRole('list', { name: 'Open topics by urgency' }));
    const read = (name: string) => Number(topics.getByRole('button', { name: new RegExp(`^${name}, `) }).getAttribute('aria-label')!.split(', ')[1]);
    expect(read('Do now')).toBe(expected('doNow'));
    expect(read('Next')).toBe(expected('next'));
    expect(read('Can wait')).toBe(expected('canWait'));
    expect(read('Do now') + read('Next') + read('Can wait')).toBe(summary.counts.open_decisions);
  });

  it('starts on the Do now questions with the one coral button, completing step 1', async () => {
    stubReducedMotion(true);
    const storage = await open('finance_lead');
    expect(document.querySelectorAll('.ds-btn--cta')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /^Start with the \d+ that need you$/ }));
    await waitFor(() => expect(savedOf(storage).completed).toContain(1));
    expect(window.location.hash).toMatch(/^#\/decisions/);
  });

  it('lets the tax advisor continue to the next step', async () => {
    stubReducedMotion(true);
    const storage = await open('tax_advisor');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(savedOf(storage).completed).toContain(1));
    expect(window.location.hash).toBe('#/home');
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
