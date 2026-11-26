// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { resetQuickCheck } from '../../../src/screens/home/answers';
import { formatMoney, toCents } from '../../../src/data/money';
import { findWhileChecking, groupDecisions } from '../../../src/domain';
import { resolvePriorityRules, loadProfile } from '../../../src/profile';
import { loadBooksOnce, savedAs } from '../../app/helpers';

const NORDLICHT = 'nordlicht';
const profile = loadProfile(NORDLICHT);
const money = (cents: number, currency = 'EUR') => formatMoney(cents, currency, profile.locale);
const normal = (text: string) => text.replace(/\s/g, ' ');

beforeEach(() => {
  window.history.replaceState(null, '', '#/home');
  resetQuickCheck();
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

  it('opens the lineage panel from a figure', async () => {
    await renderHome('finance_lead');
    fireEvent.click(within(screen.getByRole('list', { name: 'What arrived' })).getByRole('button', { name: /^Open receivables/ }));
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });

  it('says where the person stands in the greeting', async () => {
    const b = await books();
    await renderHome('finance_lead');
    expect(screen.getByText(`Step 2 of 5 · ${b.summary.counts.open_decisions} questions are waiting for you`)).toBeTruthy();
  });
});

describe('the home screen: what needs you', () => {
  it('lists the open groups with Do now first, and opens a group on the decisions screen', async () => {
    const b = await books();
    const groups = groupDecisions(b, resolvePriorityRules(profile));
    await renderHome('finance_lead');
    const list = within(screen.getByRole('group', { name: 'Open questions, by urgency' }));
    const headings = list.getAllByRole('heading', { level: 3 }).map((h) => h.textContent ?? '');
    expect(headings[0]).toMatch(/^Do now/);
    expect(headings.map((h) => h.replace(/\d+$/, ''))).toEqual(
      (['doNow', 'next', 'canWait'] as const).filter((label) => groups.some((g) => g.label === label)).map((label) => ({ doNow: 'Do now', next: 'Next', canWait: 'Can wait' })[label]),
    );
    const first = groups.find((g) => g.label === 'doNow')!;
    expect(list.getAllByRole('button', { name: /questions?$/ }).length).toBeGreaterThan(0);
    fireEvent.click(list.getAllByRole('button').filter((el) => el.closest('li'))[0]);
    await waitFor(() => expect(decodeURIComponent(window.location.hash)).toBe(`#/decisions/${first.id}`));
  });
});

describe('the home screen: found while checking', () => {
  it('lists the four findings with their amounts', async () => {
    const b = await books();
    const findings = findWhileChecking(b);
    expect(findings).toHaveLength(4);
    await renderHome('finance_lead');
    const section = within(screen.getByRole('region', { name: 'Found while checking' }));
    for (const finding of findings) {
      const card = section.getByRole('heading', { level: 3, name: profile.strings.en[finding.titleKey] }).closest('li')!;
      for (const amount of finding.amounts) {
        expect(normal(card.textContent ?? '')).toContain(normal(money(amount.cents, amount.currency)));
      }
    }
    const credit = findings.find((f) => f.kind === 'openCreditNotesLeftOut')!;
    expect(normal(section.getByRole('heading', { level: 3, name: /credit notes/ }).closest('li')!.textContent ?? '')).toContain(
      normal(money(credit.amounts.find((a) => a.key === 'finding.amount.creditNotesLeftOut')!.cents)),
    );
  });

  it('opens an amount in a finding in the lineage panel', async () => {
    await renderHome('finance_lead');
    const section = within(screen.getByRole('region', { name: 'Found while checking' }));
    fireEvent.click(section.getAllByRole('button').find((el) => /Credit notes left out/.test(el.getAttribute('aria-label') ?? ''))!);
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });
});

describe('the home screen: the quick check', () => {
  it('shows the details from the summary, and confirms in one click', async () => {
    const b = await books();
    await renderHome('finance_lead');
    const company = screen.getByRole('article', { name: 'Is this you?' });
    expect(company.textContent).toContain(b.summary.customer.chart_of_accounts);
    expect(company.textContent).toContain(b.summary.customer.base_currency);
    const people = screen.getByRole('article', { name: "Here's who I found" });
    for (const user of b.summary.customer.users) expect(people.textContent).toContain(user.name);
    fireEvent.click(within(company).getByRole('button', { name: "Yes, that's right" }));
    expect(within(company).getByText('Confirmed')).toBeTruthy();
    expect(within(company).queryByRole('button', { name: "Yes, that's right" })).toBeNull();
  });

  it('records a correction as a finding for the tax advisor, and shows it to them', async () => {
    await renderHome('finance_lead');
    const language = screen.getByRole('article', { name: 'Language' });
    fireEvent.click(within(language).getByRole('button', { name: 'Not quite' }));
    expect(within(language).getByRole('button', { name: 'Note it for the tax advisor' }).hasAttribute('disabled')).toBe(true);
    fireEvent.change(within(language).getByLabelText('What is different?'), { target: { value: 'We work in German' } });
    fireEvent.click(within(language).getByRole('button', { name: 'Note it for the tax advisor' }));
    expect(within(language).getByText('Noted for your tax advisor: We work in German')).toBeTruthy();
    const findings = within(screen.getByRole('region', { name: 'Found while checking' }));
    expect(findings.getByText(/We work in German/)).toBeTruthy();
    cleanup();

    await renderHome('tax_advisor');
    const advisorFindings = within(screen.getByRole('region', { name: 'Found while checking' }));
    expect(advisorFindings.getByText(/We work in German/)).toBeTruthy();
  });
});

describe('the home screen: hand it over', () => {
  it('stays hidden while Do now questions are open', async () => {
    await renderHome('finance_lead');
    expect(screen.queryByRole('button', { name: 'Hand it over' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Start on the questions' })).toBeTruthy();
  });

  it('appears once no Do now question is left, and leads to the hand-over', async () => {
    const b = await books();
    const groups = groupDecisions(b, resolvePriorityRules(profile));
    const decisions = Object.fromEntries(
      groups.flatMap((g) => g.questions.filter((q) => q.label === 'doNow').map((q) => [q.decisionId, { option: 'x', by: 'finance_lead', at: '2026-11-26T10:00:00.000Z' }])),
    );
    await renderHome('finance_lead', { decisions });
    fireEvent.click(screen.getByRole('button', { name: 'Hand it over' }));
    await waitFor(() => expect(window.location.hash).toBe('#/handover'));
  });
});

describe('the home screen: roles', () => {
  it('gives the managing director two lines and no decide controls or details', async () => {
    const b = await books();
    await renderHome('owner');
    expect(screen.getByText('Yes. Your books arrived and they balance.')).toBeTruthy();
    expect(screen.getByText(`No. ${b.summary.counts.open_decisions} questions are with your finance lead.`)).toBeTruthy();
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
    expect(screen.queryByRole('button', { name: 'Hand it over' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Follow a number to its source' })).toBeTruthy();
  });
});
