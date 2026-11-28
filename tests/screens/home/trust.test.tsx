// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import { formatMoney, toCents } from '../../../src/data/money';
import { groupDecisions } from '../../../src/domain';
import { loadProfile, resolvePriorityRules } from '../../../src/profile';
import summary from '../../../engine-output/summary.json';
import { fakeStorage, loadBooksOnce, savedAs } from '../../app/helpers';

// Decision 149, the trust gaps a first-time finance lead found: proof against the old system before
// confirming, counts that follow the loads, a home that moves with the review, and findings that can be handled.
const NORDLICHT = 'nordlicht';
const savedOf = (storage: ReturnType<typeof fakeStorage>): AppState => JSON.parse(storage.data[storageKey(NORDLICHT)]);
const normal = (text: string) => text.replace(/\s/g, ' ');

beforeEach(() => {
  window.history.replaceState(null, '', '#/home');
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({ matches: query.includes('prefers-reduced-motion'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }),
  });
});
afterEach(cleanup);

const dialog = () => within(screen.getByRole('dialog'));

describe('the onboarding shows its proof', () => {
  it('says what did not come over once the loads have played', async () => {
    render(<App load={loadBooksOnce} storage={savedAs(NORDLICHT, { role: 'finance_lead', completed: [0], onboarded: false })} />);
    fireEvent.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: "Let's go" }));
    expect(dialog().getByText(`Nothing was lost: ${summary.counts.duplicate_rows_removed} duplicate rows removed, ${summary.counts.rows_rejected} rejected, and the bank file that stopped ran again in full.`)).toBeTruthy();
  });

  it("puts the old system's own totals beside what came over, and the credit notes it leaves out, before Looks alright", async () => {
    render(<App load={loadBooksOnce} storage={savedAs(NORDLICHT, { role: 'finance_lead', completed: [0], onboarded: false })} />);
    fireEvent.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: "Let's go" }));
    fireEvent.click(dialog().getByRole('button', { name: 'Next' }));
    expect(dialog().getByText(/totals match, to the cent/)).toBeTruthy();
    const table = within(dialog().getByRole('table'));
    const sales = table.getAllByRole('row').find((row) => /^Sales invoices( \(EUR\))?\s*\d/.test(row.textContent ?? ''))!;
    const expected = normal(formatMoney(toCents(summary.totals_by_currency_original['receivable:invoice:EUR']), 'EUR', 'de-DE'));
    expect(within(sales).getAllByRole('cell').slice(0, 2).map((c) => normal(c.textContent ?? ''))).toEqual([expected, expected]);
    expect(table.getAllByLabelText('Matches')).toHaveLength(Object.keys(summary.totals_by_currency_original).length);
    expect(dialog().getByText(/40 open credit notes/)).toBeTruthy();
  });
});

describe('home moves with the review', () => {
  it('counts only open questions on the review step and in What came over', async () => {
    const books = await loadBooksOnce();
    const groups = groupDecisions(books, resolvePriorityRules(loadProfile(NORDLICHT)));
    const rounding = groups.filter((g) => g.id.startsWith('rounding_difference')).flatMap((g) => g.decisionIds);
    const decisions = Object.fromEntries(rounding.map((id) => [id, { option: books.decisionById.get(id)!.options[0].id, by: 'finance_lead', at: '2026-11-28T10:00:00.000Z' }]));
    render(<App load={loadBooksOnce} storage={savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1], decisions })} />);
    await screen.findByRole('heading', { level: 1 });
    const open = summary.counts.open_decisions - rounding.length;
    expect(screen.getByText(`Review your books`).closest('li')!.textContent).toContain(`${open} questions`);
    const sales = within(screen.getByRole('table', { name: 'Records that came over, by kind' })).getByRole('row', { name: /^Sales invoices/ });
    const salesInvoices = books.invoices.filter((i) => i.direction === 'receivable' && i.type === 'invoice');
    const stillOpen = salesInvoices.filter((i) => i.decision_ids.some((id) => !(id in decisions))).length;
    expect(within(sales).getAllByRole('cell')[3].textContent).toBe(String(stillOpen));
  });
});

describe('home counts like the review (decision 169)', () => {
  it('leaves a question that waits for a customer reply out of "Review your books"', async () => {
    const books = await loadBooksOnce();
    const first = books.decisions[0].id;
    const waiting = { [first]: { by: 'finance_lead', at: '2026-11-28T10:00:00.000Z', to: 'x@example.com', subject: 's', body: 'b' } };
    render(<App load={loadBooksOnce} storage={savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1], waiting })} />);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText('Review your books').closest('li')!.textContent).toContain(`${summary.counts.open_decisions - 1} questions`);
  });

  it('names the person on the sign-in card instead of repeating the role', async () => {
    window.history.replaceState(null, '', '#/welcome');
    render(<App load={loadBooksOnce} storage={fakeStorage()} />);
    expect(await screen.findByText('Dwight Schrute')).toBeTruthy();
    expect(screen.getAllByText('Finance lead')).toHaveLength(1);
  });
});

describe('findings can be handled', () => {
  const openFindings = () => {
    fireEvent.click(screen.getByRole('button', { name: 'See them' }));
    return within(screen.getByRole('region', { name: 'Found while checking' }));
  };

  it('marks a finding read with Got it, and the hand-over counts only the unread ones', async () => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1] });
    render(<App load={loadBooksOnce} storage={storage} />);
    await screen.findByRole('heading', { level: 1 });
    const findings = openFindings();
    fireEvent.click(findings.getByRole('button', { name: 'Invoices paid too much' }));
    fireEvent.click(findings.getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(Object.keys(savedOf(storage).findingsRead)).toHaveLength(1));
    expect(findings.getAllByText('Read')).toHaveLength(1);
    cleanup();
    window.history.replaceState(null, '', '#/handover');
    render(<App load={loadBooksOnce} storage={storage} />);
    expect(await screen.findByText('3 findings are waiting to be read.')).toBeTruthy();
  });

  it('keeps a note for the tax advisor with the finding', async () => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1] });
    render(<App load={loadBooksOnce} storage={storage} />);
    await screen.findByRole('heading', { level: 1 });
    const findings = openFindings();
    fireEvent.click(findings.getByRole('button', { name: /Credit notes missing/ }));
    fireEvent.click(findings.getByRole('button', { name: 'Add a note for my tax advisor' }));
    fireEvent.change(findings.getByLabelText('Your note for the tax advisor'), { target: { value: 'Please net them' } });
    fireEvent.click(findings.getByRole('button', { name: 'Save note' }));
    await waitFor(() => expect(Object.values(savedOf(storage).findingsRead)[0]).toMatchObject({ note: 'Please net them' }));
    expect(findings.getByText('Your note: “Please net them”')).toBeTruthy();
  });
});
