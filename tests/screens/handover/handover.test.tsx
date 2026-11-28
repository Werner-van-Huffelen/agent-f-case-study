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

const strings = enNordlicht.en as Record<string, string>;
/** A sentence of the checklist, with its count. */
const said = (key: string, count: number) => (count === 1 && strings[`${key}.one`] ? strings[`${key}.one`] : strings[key]).replace('{count}', String(count));
const checklist = () => within(screen.getByRole('region', { name: 'Before you sign off' }));
const openSummary = () => fireEvent.click(screen.getByRole('button', { name: 'What you are signing' }));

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

// With Do now questions open, the dialog asks for a deliberate tick before Sign off (decision 157, amending #89).
const tickIfAsked = () => {
  const box = within(screen.getByRole('dialog')).queryByRole('checkbox', { name: /^I understand/ });
  if (box && !(box as HTMLInputElement).checked) fireEvent.click(box);
};


describe('the hand-over: sign-off never blocks (decision #89)', () => {
  it('keeps the sign-off available, and lists the open Do now and tax questions with a link to the first one', async () => {
    const storage = saved('finance_lead');
    await renderHandover(storage);
    const count = await openDoNow();
    expect(count).toBeGreaterThan(0);

    const button = screen.getByRole('button', { name: 'Sign off the books' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    const list = checklist();
    expect(list.getByText(said('handover.check.doNow.open', count))).toBeTruthy();
    const taxOpen = await openTax();
    // The tax line counts the tax questions that aren't Do now, so no question counts twice.
    if (taxOpen > count) expect(list.getByText(/more tax questions? (is|are) still open/)).toBeTruthy();

    fireEvent.click(list.getByRole('button', { name: /^Finish (open questions|the open question)$/ }));
    expect(window.location.hash).toMatch(/^#\/decisions/);
    expect(stateOf(storage).signedOff).toBeNull();
  });

  it('signs off with Do now questions still open, and records who', async () => {
    const storage = saved('finance_lead');
    await renderHandover(storage);
    expect(await openDoNow()).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Sign off the books' }));
    // Signing off asks first (decision 123); nothing is signed until it is confirmed.
    expect(stateOf(storage).signedOff).toBeNull();
    await screen.findByRole('dialog');
    tickIfAsked();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Sign off$/ }));
    await waitFor(() => expect(stateOf(storage).signedOff).toEqual({ by: 'finance_lead', at: NOW.toISOString() }));
    expect(await screen.findByText('Signed off')).toBeTruthy();
    expect(stateOf(storage).completed).toContain(5);
  });

  it('lists open tax questions even when no Do now question is left', async () => {
    const decisions = await answers((label) => label !== 'doNow');
    const taxOpen = await openTax(decisions);
    await renderHandover(saved('finance_lead', { decisions }));
    const list = checklist();
    expect(list.getByText('No Do now questions are open.')).toBeTruthy();
    if (taxOpen === 0) {
      expect(list.queryByRole('button', { name: /^Finish (open questions|the open question)$/ })).toBeNull();
    } else {
      expect(list.getByText(said('handover.check.tax.open', taxOpen))).toBeTruthy();
      expect(list.getByRole('button', { name: /^Finish (open questions|the open question)$/ })).toBeTruthy();
    }
    expect((screen.getByRole('button', { name: 'Sign off the books' }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('the checklist adds up', () => {
  it('counts an open tax question that is not Do now once, on the tax line only', async () => {
    const books = await loadBooksOnce();
    const groups = groupDecisions(books, resolvePriorityRules(profile));
    const taxQuestion = groups.filter((g) => g.tier === 'tax').flatMap((g) => g.questions).find((q) => q.label !== 'doNow');
    expect(taxQuestion).toBeTruthy();
    const decisions = await answers(() => false);
    delete decisions[taxQuestion!.decisionId];
    await renderHandover(saved('finance_lead', { decisions }));
    const list = checklist();
    expect(list.getByText(said('handover.check.tax.open', 1))).toBeTruthy();
    expect(list.getByText('Nothing else is open.')).toBeTruthy();
  });
});

describe('signing off', () => {
  it('signs off and records who, with only Can wait and Next questions (and no Do now question) left open', async () => {
    const decisions = await answers((label) => label !== 'doNow');
    const storage = saved('finance_lead', { decisions });
    await renderHandover(storage);

    const button = screen.getByRole('button', { name: 'Sign off the books' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(screen.queryByText(/Do now questions are still open/)).toBeNull();
    fireEvent.click(button);
    await screen.findByRole('dialog');
    tickIfAsked();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Sign off$/ }));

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
    openSummary();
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
    openSummary();
    expect(screen.getByText(`The engine booked ${invoices_loaded} invoices and matched ${bank_transactions_matched} of ${bank_transactions_loaded} bank transactions.`)).toBeTruthy();
    expect(screen.getByText(/^You answered one question, and you can undo it/)).toBeTruthy();
  });

  it('says that nothing is open when everything is answered, and signing off is possible', async () => {
    const decisions = await answers(() => false);
    await renderHandover(saved('finance_lead', { decisions }));
    expect(checklist().getByText('Nothing else is open.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Sign off the books' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('says the figures stay provisional while questions are open, never "ready for the first VAT return" (decision 126)', async () => {
    await renderHandover(saved('finance_lead'));
    expect(screen.getByText(/stay provisional after you sign off/)).toBeTruthy();
    expect(screen.queryByText(/ready for the first VAT return/)).toBeNull();
  });

  it('ends on "ready for the first VAT return" once every question is answered', async () => {
    await renderHandover(saved('finance_lead', { decisions: await answers(() => false) }));
    expect(screen.getByText(/the books are ready for the first VAT return and the first month-end close/)).toBeTruthy();
  });
});

describe('inviting the tax advisor with the sign-off', () => {
  const signOffButton = () => screen.getByRole('button', { name: 'Sign off the books' });

  it('has no invite section on the page, only a checkbox in the confirm dialog, on by default', async () => {
    await renderHandover(saved('finance_lead'));
    expect(screen.queryByRole('region', { name: 'Invite your tax advisor' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Invite / })).toBeNull();
    fireEvent.click(signOffButton());
    const box = within(screen.getByRole('dialog')).getByRole('checkbox', { name: /^Invite Angela Martin \(angela\.martin@[^)]+\) to the books \(read-only\)$/ }) as HTMLInputElement;
    expect(box.checked).toBe(true);
  });

  it('stores the invite with the sign-off, and says the tax advisor was invited and that nothing is sent', async () => {
    const storage = saved('finance_lead');
    await renderHandover(storage);
    fireEvent.click(signOffButton());
    await screen.findByRole('dialog');
    tickIfAsked();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Sign off$/ }));
    await waitFor(() => expect(stateOf(storage).invited).toEqual({ tax_advisor: { by: 'finance_lead', at: NOW.toISOString() } }));
    const done = screen.getByRole('status');
    expect(done.textContent).toContain('Angela Martin is invited to the books'); // by name, from the company details (decision 169)
    expect(done.textContent).toContain('sends no e-mail');
    expect(done.textContent).not.toMatch(/@/);
  });

  it('stores no invite when the checkbox is taken off, and says nothing about one', async () => {
    const storage = saved('finance_lead');
    await renderHandover(storage);
    fireEvent.click(signOffButton());
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('checkbox', { name: /^Invite Angela Martin/ }));
    await screen.findByRole('dialog');
    tickIfAsked();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Sign off$/ }));
    await waitFor(() => expect(stateOf(storage).signedOff).not.toBeNull());
    expect(stateOf(storage).invited).toEqual({});
    expect(screen.getByRole('status').textContent).not.toContain('invited');
  });

  it('puts the checkbox back on the next time the dialog opens', async () => {
    await renderHandover(saved('finance_lead'));
    fireEvent.click(signOffButton());
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('checkbox', { name: /^Invite Angela Martin/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Not yet' }));
    fireEvent.click(signOffButton());
    expect((within(screen.getByRole('dialog')).getByRole('checkbox', { name: /^Invite Angela Martin/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('asks for a tick before signing off with Do now questions open, then signs off (decision 157)', async () => {
    const storage = saved('finance_lead');
    await renderHandover(storage);
    fireEvent.click(signOffButton());
    const dialog = within(screen.getByRole('dialog'));
    expect((dialog.getByRole('button', { name: /^Sign off$/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(dialog.getByRole('checkbox', { name: /^I understand/ }));
    expect((dialog.getByRole('button', { name: /^Sign off$/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('says the Do now question that waits for a reply once, in the tick, and renames the page after sign-off (decision 169)', async () => {
    const books = await loadBooksOnce();
    const groups = groupDecisions(books, resolvePriorityRules(loadProfile('nordlicht')));
    const doNowIds = groups.flatMap((g) => g.questions).filter((q) => q.label === 'doNow').map((q) => q.decisionId);
    const waiting = Object.fromEntries(doNowIds.map((id) => [id, { by: 'finance_lead', at: NOW.toISOString(), to: 'x@example.com', subject: 's', body: 'b' }]));
    const storage = saved('finance_lead', { waiting });
    await renderHandover(storage);
    fireEvent.click(signOffButton());
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('checkbox', { name: /wait for customers' replies|waits for the customer's reply/ })).toBeTruthy();
    expect(dialog.queryByText(/wait(s)? for a customer's reply\. (The reply goes|Replies go)/)).toBeNull();
    fireEvent.click(dialog.getByRole('checkbox', { name: /^I understand/ }));
    fireEvent.click(dialog.getByRole('button', { name: /^Sign off$/ }));
    expect(await screen.findByText('Signed off. This is what your tax advisor got.')).toBeTruthy();
  });

  it('still signs off with open questions (#89)', async () => {
    const storage = saved('finance_lead');
    await renderHandover(storage);
    fireEvent.click(signOffButton());
    await screen.findByRole('dialog');
    tickIfAsked();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Sign off$/ }));
    await waitFor(() => expect(stateOf(storage).signedOff).not.toBeNull());
  });
});

describe('roles', () => {
  it('shows the tax advisor the summary read-only: no sign-off, no invite, no decide controls', async () => {
    const storage = saved('tax_advisor');
    await renderHandover(storage);
    openSummary();
    expect(screen.getByRole('button', { name: /^Open receivables/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign off the books' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Invite / })).toBeNull();
    expect(screen.getByText('Only the finance lead can sign off the books.')).toBeTruthy();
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
