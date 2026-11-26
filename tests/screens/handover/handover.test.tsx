// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AppDataProvider } from '../../../src/app/AppData';
import { AppStateProvider } from '../../../src/app/AppState';
import { NavigationProvider } from '../../../src/app/Navigation';
import { HandoverScreen } from '../../../src/screens/handover';
import { storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import { formatMoney } from '../../../src/data/money';
import { groupDecisions } from '../../../src/domain';
import { ProfileProvider, loadProfile, resolvePriorityRules } from '../../../src/profile';
import { fakeStorage, loadBooksOnce, savedAs } from '../../app/helpers';
import enNordlicht from '../../../customers/nordlicht/strings/handover.json';
import enSaas from '../../../customers/example-saas/strings/handover.json';

const NORDLICHT = 'nordlicht';
const profile = loadProfile(NORDLICHT);
const NOW = new Date('2026-11-26T10:00:00.000Z');

beforeEach(() => window.history.replaceState(null, '', '#/handover'));
afterEach(cleanup);

const saved = (role: string, changes: Partial<AppState> = {}) => savedAs(NORDLICHT, { role, completed: [0, 1, 2, 3, 4], step: 4, ...changes });
const stateOf = (storage: ReturnType<typeof fakeStorage>): AppState => JSON.parse(storage.data[storageKey(NORDLICHT)]);

async function renderHandover(storage: ReturnType<typeof fakeStorage>) {
  // Only this screen with the app's providers: the other screens are built at the same time.
  render(
    <ProfileProvider search="" defaultCustomer={NORDLICHT}>
      <AppStateProvider storage={storage} now={() => NOW}>
        <NavigationProvider defaultView="handover">
          <AppDataProvider load={loadBooksOnce}>
            <HandoverScreen />
          </AppDataProvider>
        </NavigationProvider>
      </AppStateProvider>
    </ProfileProvider>,
  );
  return screen.findByRole('heading', { level: 1, name: 'Hand it over' });
}

/** The decisions of every question, answered with its first option, optionally leaving some open. */
async function answers(keepOpen: (label: string) => boolean): Promise<AppState['decisions']> {
  const books = await loadBooksOnce();
  const groups = groupDecisions(books, resolvePriorityRules(profile));
  const decisions: AppState['decisions'] = {};
  for (const group of groups) {
    for (const question of group.questions) {
      if (keepOpen(question.label)) continue;
      decisions[question.decisionId] = { option: books.decisionById.get(question.decisionId)!.options[0].id, by: 'finance_lead', at: NOW.toISOString() };
    }
  }
  return decisions;
}

const openDoNow = async () => {
  const books = await loadBooksOnce();
  return groupDecisions(books, resolvePriorityRules(profile)).flatMap((g) => g.questions).filter((q) => q.label === 'doNow').length;
};

const openTax = async (decisions: AppState['decisions'] = {}) => {
  const books = await loadBooksOnce();
  return groupDecisions(books, resolvePriorityRules(profile))
    .filter((g) => g.tier === 'tax')
    .reduce((n, g) => n + g.decisionIds.filter((id) => !(id in decisions)).length, 0);
};

describe('the hand-over: sign-off never blocks (decision #89)', () => {
  it('keeps the sign-off available, and lists the open Do now and tax questions with a link to the first one', async () => {
    const storage = saved('finance_lead');
    await renderHandover(storage);
    const count = await openDoNow();
    expect(count).toBeGreaterThan(0);

    const button = screen.getByRole('button', { name: 'Sign off the books' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Some questions are still open');
    expect(alert.textContent).toContain(`Do now questions still open: ${count}.`);
    const taxOpen = await openTax();
    if (taxOpen > 0) expect(alert.textContent).toContain(`Tax questions still open: ${taxOpen}.`);

    fireEvent.click(within(alert).getByRole('button', { name: 'Go to the first one' }));
    expect(window.location.hash).toMatch(/^#\/decisions/);
    expect(stateOf(storage).signedOff).toBeNull();
  });

  it('signs off with Do now questions still open, and records who', async () => {
    const storage = saved('finance_lead');
    await renderHandover(storage);
    expect(await openDoNow()).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Sign off the books' }));
    await waitFor(() => expect(stateOf(storage).signedOff).toEqual({ by: 'finance_lead', at: NOW.toISOString() }));
    expect(await screen.findByText('Signed off')).toBeTruthy();
    expect(stateOf(storage).completed).toContain(5);
  });

  it('warns about open tax questions even when no Do now question is left', async () => {
    const decisions = await answers((label) => label !== 'doNow');
    const taxOpen = await openTax(decisions);
    await renderHandover(saved('finance_lead', { decisions }));
    if (taxOpen === 0) {
      expect(screen.queryByRole('alert')).toBeNull();
    } else {
      expect(screen.getByRole('alert').textContent).toContain(`Tax questions still open: ${taxOpen}.`);
      expect(screen.getByRole('alert').textContent).not.toContain('Do now questions still open');
    }
    expect((screen.getByRole('button', { name: 'Sign off the books' }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('signing off', () => {
  it('signs off and records who, with only Can wait and Next questions (and no Do now question) left open', async () => {
    const decisions = await answers((label) => label !== 'doNow');
    const storage = saved('finance_lead', { decisions });
    await renderHandover(storage);

    const button = screen.getByRole('button', { name: 'Sign off the books' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(screen.queryByText(/Do now questions still open/)).toBeNull();
    fireEvent.click(button);

    await waitFor(() => expect(stateOf(storage).signedOff).toEqual({ by: 'finance_lead', at: NOW.toISOString() }));
    const done = await screen.findByText('Signed off');
    expect(done.closest('.ds-alert')!.textContent).toContain('Finance lead');
    expect(screen.queryByRole('button', { name: 'Sign off the books' })).toBeNull();
    expect(stateOf(storage).completed).toContain(5);
  });

  it('shows who signed after a reload, and offers no way to sign again', async () => {
    const storage = saved('finance_lead', { signedOff: { by: 'finance_lead', at: NOW.toISOString() } });
    await renderHandover(storage);
    expect(screen.getByText('Signed off')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign off the books' })).toBeNull();
  });
});

describe('the summary', () => {
  it('shows the open receivables as an Amount that opens its lineage, provisional while questions are open', async () => {
    const books = await loadBooksOnce();
    await renderHandover(saved('finance_lead'));
    const amount = screen.getByRole('button', { name: /^Open receivables/ });
    expect(amount.textContent).toContain(formatMoney(books.openItems.receivables, 'EUR', profile.locale));
    expect(amount.getAttribute('aria-label')).toMatch(/Provisional/);
    expect(books.openItems.receivables).toBeGreaterThan(0);
  });

  it('counts what the engine decided from the summary and what people decided from the store', async () => {
    const books = await loadBooksOnce();
    const first = books.decisions[0];
    await renderHandover(saved('finance_lead', { decisions: { [first.id]: { option: first.options[0].id, by: 'finance_lead', at: NOW.toISOString() } } }));
    const { invoices_loaded, bank_transactions_matched, bank_transactions_loaded } = books.summary.counts;
    expect(screen.getByText(new RegExp(`^${invoices_loaded} invoices booked, and ${bank_transactions_matched} of ${bank_transactions_loaded} bank transactions`))).toBeTruthy();
    expect(screen.getByText(/^1 questions answered by your team/)).toBeTruthy();
  });

  it('says that nothing is open when everything is answered, and signing off is possible', async () => {
    const decisions = await answers(() => false);
    await renderHandover(saved('finance_lead', { decisions }));
    expect(screen.getByText('Nothing is open')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Sign off the books' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('ends on "ready for the first VAT return", not "import done"', async () => {
    await renderHandover(saved('finance_lead'));
    expect(screen.getByText(/ready for the first VAT return and the first month-end close/)).toBeTruthy();
  });
});

describe('inviting the tax advisor', () => {
  it('shows who would be invited and what they see, without any e-mail address, and sends nothing', async () => {
    const books = await loadBooksOnce();
    const advisor = books.summary.customer.users.find((user) => user.role === 'tax_advisor')!;
    await renderHandover(saved('finance_lead'));
    const section = screen.getByRole('region', { name: 'Invite your tax advisor' });
    expect(section.textContent).toContain(advisor.name);
    expect(section.textContent).toContain("Can't change anything");
    expect(section.textContent).not.toMatch(/@/);

    fireEvent.click(within(section).getByRole('button', { name: `Invite ${advisor.name}` }));
    expect(within(section).getByText(/no e-mail is sent/)).toBeTruthy();
    expect(within(section).queryByRole('button')).toBeNull();
  });
});

describe('roles', () => {
  it('shows the tax advisor the summary read-only: no sign-off, no invite, no decide controls', async () => {
    const storage = saved('tax_advisor');
    await renderHandover(storage);
    expect(screen.getByText('Sign-off summary')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Open receivables/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign off the books' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Invite / })).toBeNull();
    expect(screen.getByText("Signing off isn't part of your role")).toBeTruthy();
    expect(document.body.textContent).toContain('Finance lead');
    expect(stateOf(storage).signedOff).toBeNull();
  });

  it('shows no IBAN or e-mail address to the tax advisor', async () => {
    await renderHandover(saved('tax_advisor'));
    expect(document.body.textContent).not.toMatch(/[A-Z]{2}\d{2}[A-Z0-9]{10,}/);
    expect(document.body.textContent).not.toMatch(/\S+@\S+\.\S+/);
  });
});

describe('strings', () => {
  it('are the same keys in both customers', () => {
    expect(Object.keys(enSaas.en).sort()).toEqual(Object.keys(enNordlicht.en).sort());
  });
});
