// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { formatMoney, toCents } from '../../../src/data/money';
import { findWhileChecking, groupDecisions } from '../../../src/domain';
import { resolvePriorityRules, loadProfile } from '../../../src/profile';
import { loadBooksOnce, savedAs } from '../../app/helpers';
import { visibleText } from '../content/words';

const NORDLICHT = 'nordlicht';
const profile = loadProfile(NORDLICHT);
const money = (cents: number, currency = 'EUR') => formatMoney(cents, currency, profile.locale);
const normal = (text: string) => text.replace(/\s/g, ' ');

beforeEach(() => {
  window.history.replaceState(null, '', '#/home');
});
afterEach(cleanup);

async function renderHome(role: string, extra: Parameters<typeof savedAs>[1] = {}) {
  render(<App load={loadBooksOnce} storage={savedAs(NORDLICHT, { role, completed: [0, 1], ...extra })} />);
  return screen.findByRole('heading', { level: 1, name: 'Your books' });
}

const books = () => loadBooksOnce();

describe('the home screen: figures', () => {
  it('shows the engine figures, each opening its lineage, and the credit notes beside the receivables', async () => {
    const b = await books();
    await renderHome('finance_lead');
    const figures = within(screen.getByRole('list', { name: 'What arrived' }));
    const receivables = figures.getByRole('button', { name: /^Open receivables/ });
    expect(normal(receivables.textContent ?? '')).toContain(normal(money(toCents(b.summary.open_items_eur_only.receivables))));
    expect(normal(figures.getByRole('button', { name: /^Open credit notes/ }).textContent ?? '')).toContain(normal(money(b.openItems.creditNotes)));
    expect(normal(figures.getByRole('button', { name: /^Open payables/ }).textContent ?? '')).toContain(normal(money(toCents(b.summary.open_items_eur_only.payables))));
    expect(normal(figures.getByRole('button', { name: /^Books balance/ }).textContent ?? '')).toContain(normal(money(toCents(b.summary.balance_check.debits_eur))));
    expect(figures.getByRole('button', { name: /^Questions for you/ }).textContent).toContain(String(b.summary.counts.open_decisions));
  });

  it('opens the open receivables as the filtered list on Invoices, not the side panel (decision 135)', async () => {
    await renderHome('finance_lead');
    fireEvent.click(within(screen.getByRole('list', { name: 'What arrived' })).getByRole('button', { name: /^Open receivables/ }));
    await waitFor(() => expect(window.location.hash).toBe('#/books'));
    expect(screen.queryByRole('complementary', { name: 'Where this number comes from' })).toBeNull();
  });

  it('still opens the lineage panel from the books balance', async () => {
    await renderHome('finance_lead');
    fireEvent.click(within(screen.getByRole('list', { name: 'What arrived' })).getByRole('button', { name: /^Books balance/ }));
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });

  it('leads with the next step: how many Do now questions need the person, and the one button that starts on them', async () => {
    const b = await books();
    const groups = groupDecisions(b, resolvePriorityRules(profile));
    const doNow = groups.flatMap((g) => g.questions).filter((q) => q.label === 'doNow').length;
    expect(doNow).toBeGreaterThan(0);
    await renderHome('finance_lead');
    const next = within(screen.getByRole('region', { name: `${doNow} questions need you first` }));
    expect(next.getByText('They can change your VAT return.')).toBeTruthy();
    fireEvent.click(next.getByRole('button', { name: 'Start on the questions' }));
    await waitFor(() => expect(window.location.hash).toBe('#/decisions'));
  });

  it('has one coral button, and does not repeat the list of questions or the greeting', async () => {
    await renderHome('finance_lead');
    expect(document.querySelectorAll('.ds-btn--cta')).toHaveLength(1);
    expect(screen.queryByRole('group', { name: 'Open questions, by urgency' })).toBeNull();
    expect(screen.queryByText(/^Step 2 of 5/)).toBeNull();
  });
});

describe('the home screen: found while checking', () => {
  it('lists the four findings, one line each with its title, and their amounts behind the title', async () => {
    const b = await books();
    const findings = findWhileChecking(b);
    expect(findings).toHaveLength(4);
    await renderHome('finance_lead');
    const section = within(screen.getByRole('region', { name: 'Found while checking' }));
    for (const finding of findings) {
      const toggle = section.getByRole('button', { name: profile.strings.en[finding.titleKey] });
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      const row = toggle.closest('li')!;
      for (const amount of finding.amounts) {
        expect(normal(row.textContent ?? '')).toContain(normal(money(amount.cents, amount.currency)));
      }
    }
    const credit = findings.find((f) => f.kind === 'openCreditNotesLeftOut')!;
    const row = section.getByRole('button', { name: /Credit notes missing/ }).closest('li')!;
    expect(normal(row.textContent ?? '')).toContain(normal(money(credit.amounts.find((a) => a.key === 'finding.amount.creditNotesLeftOut')!.cents)));
  });

  it('shows the main amount on the line and the explanation only after opening it', async () => {
    await renderHome('finance_lead');
    const section = within(screen.getByRole('region', { name: 'Found while checking' }));
    const toggle = section.getByRole('button', { name: 'Invoices paid too much' });
    const row = toggle.closest('li')!;
    expect(visibleText(row)).toMatch(/\d/);
    expect(visibleText(row)).not.toContain('never asked what to do with the difference');
    fireEvent.click(toggle);
    expect(visibleText(row)).toContain('never asked what to do with the difference');
  });

  it('opens an amount in a finding in the lineage panel', async () => {
    await renderHome('finance_lead');
    const section = within(screen.getByRole('region', { name: 'Found while checking' }));
    fireEvent.click(section.getByRole('button', { name: /Credit notes missing/ }));
    fireEvent.click(section.getAllByRole('button').find((el) => /Credit notes left out/.test(el.getAttribute('aria-label') ?? ''))!);
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });
});

describe('the home screen: the quick check', () => {
  it('shows the company on one line, and confirms in one click', async () => {
    const b = await books();
    await renderHome('finance_lead');
    const card = screen.getByRole('region', { name: 'Is this you?' });
    expect(card.textContent).toContain(b.summary.customer.chart_of_accounts);
    expect(card.textContent).toContain(b.summary.customer.base_currency);
    expect(card.textContent).toContain('Nordlicht Werkzeuge GmbH');
    // The people and the language wait behind "Change".
    for (const user of b.summary.customer.users) expect(card.textContent).not.toContain(user.name);
    fireEvent.click(within(card).getByRole('button', { name: 'Looks right' }));
    expect(within(card).getByText('Confirmed')).toBeTruthy();
    expect(within(card).queryByRole('button', { name: 'Looks right' })).toBeNull();
  });

  it('opens the people and the language on Change, and records a correction as a finding for the tax advisor', async () => {
    const b = await books();
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1] });
    render(<App load={loadBooksOnce} storage={storage} />);
    await screen.findByRole('heading', { level: 1, name: 'Your books' });
    const card = screen.getByRole('region', { name: 'Is this you?' });
    fireEvent.click(within(card).getByRole('button', { name: 'Change' }));
    for (const user of b.summary.customer.users) expect(card.textContent).toContain(user.name);
    expect(within(card).getByRole('button', { name: 'Note it' }).hasAttribute('disabled')).toBe(true);
    fireEvent.change(within(card).getByLabelText('What is different?'), { target: { value: 'We work in German' } });
    fireEvent.click(within(card).getByRole('button', { name: 'Note it' }));
    expect(within(card).getByText(/Your tax advisor will see your note: “We work in German”/)).toBeTruthy();
    const findings = within(screen.getByRole('region', { name: 'Found while checking' }));
    expect(findings.getByText(/We work in German/)).toBeTruthy();
    cleanup();

    // The advisor opens the same saved state, so the correction survived the "reload".
    const key = Object.keys(storage.data)[0];
    storage.data[key] = JSON.stringify({ ...JSON.parse(storage.data[key]), role: 'tax_advisor' });
    render(<App load={loadBooksOnce} storage={storage} />);
    await screen.findByRole('heading', { level: 1, name: 'Your books' });
    const advisorFindings = within(screen.getByRole('region', { name: 'Found while checking' }));
    expect(advisorFindings.getByText(/We work in German/)).toBeTruthy();
  });
});

describe('the home screen: the quick check answers are kept', () => {
  it('keeps a confirmation after a reload', async () => {
    await renderHome('finance_lead', { quickCheck: { company: { status: 'confirmed' } } });
    expect(within(screen.getByRole('region', { name: 'Is this you?' })).getByText('Confirmed')).toBeTruthy();
  });

  it('opens the form on Change with the saved note, and keeps the answer if the person cancels', async () => {
    await renderHome('finance_lead', { quickCheck: { company: { status: 'corrected', note: 'We work in German', by: 'finance_lead' } } });
    const card = screen.getByRole('region', { name: 'Is this you?' });
    fireEvent.click(within(card).getByRole('button', { name: 'Change' }));
    expect((within(card).getByLabelText('What is different?') as HTMLInputElement).value).toBe('We work in German');
    fireEvent.click(within(card).getByRole('button', { name: 'Cancel' }));
    expect(within(card).getByText(/We work in German/)).toBeTruthy();
  });
});

describe('the home screen: hand it over', () => {
  it('stays hidden while Do now questions are open', async () => {
    await renderHome('finance_lead');
    expect(within(screen.getByRole('main')).queryByRole('button', { name: 'Hand it over' })).toBeNull(); // the sidebar has its own link to it
    expect(screen.getByRole('button', { name: 'Start on the questions' })).toBeTruthy();
  });

  it('appears once no Do now question is left, and leads to the hand-over', async () => {
    const b = await books();
    const groups = groupDecisions(b, resolvePriorityRules(profile));
    const decisions = Object.fromEntries(
      groups.flatMap((g) => g.questions.filter((q) => q.label === 'doNow').map((q) => [q.decisionId, { option: 'x', by: 'finance_lead', at: '2026-11-26T10:00:00.000Z' }])),
    );
    await renderHome('finance_lead', { decisions });
    expect(screen.getByRole('region', { name: 'Ready to hand over' })).toBeTruthy();
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Hand it over' }));
    await waitFor(() => expect(window.location.hash).toBe('#/handover'));
  });
});

describe('the home screen: roles', () => {
  it('gives the managing director two lines and no decide controls or details', async () => {
    const b = await books();
    await renderHome('owner');
    expect(screen.getByText('Yes, your books arrived and they balance.')).toBeTruthy();
    expect(screen.getByText(`No, your finance lead is working on ${b.summary.counts.open_decisions} questions.`)).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'What arrived' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'A quick check' })).toBeNull();
    expect(screen.queryByRole('button', { name: "Yes, that's right" })).toBeNull();
    expect(screen.queryByText(/IBAN|@/)).toBeNull();
  });

  it('gives the tax advisor the figures and the findings, read-only', async () => {
    await renderHome('tax_advisor');
    expect(screen.getByRole('list', { name: 'What arrived' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Found while checking' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: "Yes, that's right" })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start on the questions' })).toBeNull();
    expect(within(screen.getByRole('main')).queryByRole('button', { name: 'Hand it over' })).toBeNull(); // the sidebar has its own link to it
    expect(screen.getByRole('button', { name: 'Follow a number to its source' })).toBeTruthy();
  });
});

describe('the home screen: open receivables', () => {
  const receivablesCard = () => within(screen.getByRole('list', { name: 'What arrived' })).getByRole('button', { name: /^Open receivables/ });

  it('marks the open receivables provisional while questions are open, as the hand-over does', async () => {
    await renderHome('finance_lead');
    expect(receivablesCard().getAttribute('aria-label') ?? receivablesCard().textContent).toMatch(/Provisional/);
  });

  it('shows them as final when no question is open', async () => {
    const b = await books();
    const groups = groupDecisions(b, resolvePriorityRules(profile));
    const decisions: Record<string, { option: string; by: string; at: string }> = {};
    for (const id of groups.flatMap((g) => g.decisionIds)) decisions[id] = { option: b.decisionById.get(id)!.options[0].id, by: 'finance_lead', at: '2026-11-26T10:00:00.000Z' };
    await renderHome('finance_lead', { decisions });
    expect(`${receivablesCard().getAttribute('aria-label') ?? ''} ${receivablesCard().textContent}`).not.toMatch(/Provisional/);
  });

  it('completes step 4 when they are opened from the home card', async () => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1] });
    render(<App load={loadBooksOnce} storage={storage} />);
    await screen.findByRole('heading', { level: 1, name: 'Your books' });
    fireEvent.click(receivablesCard());
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    const key = Object.keys(storage.data).find((k) => k.includes(NORDLICHT))!;
    expect(JSON.parse(storage.data[key]).completed).toContain(4);
  });
});
