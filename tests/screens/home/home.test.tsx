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

// Home is the overview the books arrived on (decision 145); the managing director keeps their own.
const HEADING = /^(Welcome|Your books)/;
async function renderHome(role: string, extra: Parameters<typeof savedAs>[1] = {}) {
  render(<App load={loadBooksOnce} storage={savedAs(NORDLICHT, { role, completed: [0, 1], ...extra })} />);
  return screen.findByRole('heading', { level: 1, name: HEADING });
}
const keyFigures = () => within(screen.getByRole('list', { name: 'Key figures' }));
// The findings wait behind "See them" on the "Check what we spotted" step.
const openFindings = () => {
  fireEvent.click(screen.getByRole('button', { name: 'See them' }));
  return within(screen.getByRole('region', { name: 'Found while checking' }));
};

const books = () => loadBooksOnce();

describe('the home screen: key figures', () => {
  it('shows debits, credits, open receivables and open payables from the engine', async () => {
    const b = await books();
    await renderHome('finance_lead');
    const figures = keyFigures();
    expect(normal(figures.getByRole('button', { name: /^Debits/ }).textContent ?? '')).toContain(normal(money(toCents(b.summary.balance_check.debits_eur))));
    expect(normal(figures.getByRole('button', { name: /^Credits/ }).textContent ?? '')).toContain(normal(money(toCents(b.summary.balance_check.credits_eur))));
    expect(normal(figures.getByRole('button', { name: /^Open receivables/ }).textContent ?? '')).toContain(normal(money(toCents(b.summary.open_items_eur_only.receivables))));
    expect(normal(figures.getByRole('button', { name: /^Open payables/ }).textContent ?? '')).toContain(normal(money(toCents(b.summary.open_items_eur_only.payables))));
    expect(figures.queryByRole('button', { name: /^Things to check/ })).toBeNull();
  });

  it('opens the open receivables as the filtered list on Invoices, not the side panel (decision 135)', async () => {
    await renderHome('finance_lead');
    fireEvent.click(keyFigures().getByRole('button', { name: /^Open receivables/ }));
    await waitFor(() => expect(window.location.hash).toBe('#/books'));
    expect(screen.queryByRole('complementary', { name: 'Where this number comes from' })).toBeNull();
  });

  it('opens the lineage panel from the debits', async () => {
    await renderHome('finance_lead');
    fireEvent.click(keyFigures().getByRole('button', { name: /^Debits/ }));
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });
});

describe("the home screen: what's next", () => {
  it('has four steps, from the review to the hand-over, with Start review as the one coral button', async () => {
    await renderHome('finance_lead');
    const items = [...document.querySelectorAll('.ds-arrival__steps > li .ds-arrival__step-title')].map((el) => el.textContent);
    expect(items).toEqual(['Review your books', 'Check what we spotted', 'Check your VAT figures', 'Sign off and hand over']);
    expect([...document.querySelectorAll('.ds-btn--cta')].map((b) => b.textContent)).toEqual(['Start review']);
  });

  it('starts the review on the Do now questions from the second step', async () => {
    await renderHome('finance_lead', { quickCheck: { company: { status: 'confirmed' } } });
    fireEvent.click(screen.getByRole('button', { name: 'Start review' }));
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/decisions/));
  });

  it('leads to the hand-over from the last step', async () => {
    await renderHome('finance_lead');
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Hand it over' }));
    await waitFor(() => expect(window.location.hash).toBe('#/handover'));
  });
});

describe('the home screen: found while checking', () => {
  it('lists the four findings, one line each with its title, and their amounts behind the title', async () => {
    const b = await books();
    const findings = findWhileChecking(b);
    expect(findings).toHaveLength(4);
    await renderHome('finance_lead');
    const section = openFindings();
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
    const section = openFindings();
    const toggle = section.getByRole('button', { name: 'Invoices paid too much' });
    const row = toggle.closest('li')!;
    expect(visibleText(row)).toMatch(/\d/);
    expect(visibleText(row)).not.toContain('never asked what to do with the difference');
    fireEvent.click(toggle);
    expect(visibleText(row)).toContain('never asked what to do with the difference');
  });

  it('opens an amount in a finding in the lineage panel', async () => {
    await renderHome('finance_lead');
    const section = openFindings();
    fireEvent.click(section.getByRole('button', { name: /Credit notes missing/ }));
    fireEvent.click(section.getAllByRole('button').find((el) => /Credit notes left out/.test(el.getAttribute('aria-label') ?? ''))!);
    expect(await screen.findByRole('complementary', { name: 'Where this number comes from' })).toBeTruthy();
  });
});

describe('the home screen: roles', () => {
  it('gives the managing director two lines and no decide controls or details', async () => {
    const b = await books();
    await renderHome('owner');
    expect(screen.getByText('Yes, your books arrived and they balance.')).toBeTruthy();
    expect(screen.getByText(`No, your finance lead is working on ${b.summary.counts.open_decisions} questions.`)).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Key figures' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'A quick check' })).toBeNull();
    expect(screen.queryByRole('button', { name: "Yes, that's right" })).toBeNull();
    expect(screen.queryByText(/IBAN|@/)).toBeNull();
  });

  it('gives the tax advisor the figures and the findings, read-only', async () => {
    await renderHome('tax_advisor');
    expect(screen.getByRole('list', { name: 'Key figures' })).toBeTruthy();
    expect(openFindings()).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Looks right' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start review' })).toBeNull();
    expect(document.querySelectorAll('.ds-btn--cta')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Open the record' })).toBeTruthy();
  });
});

describe('the home screen: open receivables', () => {
  const receivablesCard = () => keyFigures().getByRole('button', { name: /^Open receivables/ });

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
    await screen.findByRole('heading', { level: 1, name: HEADING });
    fireEvent.click(receivablesCard());
    await screen.findByRole('heading', { level: 1, name: 'Invoices' });
    const key = Object.keys(storage.data).find((k) => k.includes(NORDLICHT))!;
    expect(JSON.parse(storage.data[key]).completed).toContain(4);
  });
});
