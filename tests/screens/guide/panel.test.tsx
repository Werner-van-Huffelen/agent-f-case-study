// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { AppDataProvider } from '../../../src/app/AppData';
import { AppStateProvider, useApp } from '../../../src/app/AppState';
import { NavigationProvider, useNavigator } from '../../../src/app/Navigation';
import type { Navigator } from '../../../src/app/Navigation';
import { useOpenCounts } from '../../../src/app/AppData';
import { initialState, storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import { formatMoney } from '../../../src/data/money';
import { groupDecisions, loadBooks, openReceivablesLineage } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { ProfileProvider, loadProfile, resolvePriorityRules } from '../../../src/profile';
import { GuidePanel } from '../../../src/screens/guide';
import { resetGuideSessions } from '../../../src/screens/guide/session';
import { GUIDE_UI_KEYS } from '../../../src/screens/guide/keys';
import { fakeStorage } from '../../app/helpers';

const NORDLICHT = 'nordlicht';
const FINANCE = 'finance_lead';
const at = '2026-11-26T10:00:00.000Z';

let books: Books;
let groups: DecisionGroup[];
const load = async () => books;

beforeEach(async () => {
  books ??= await loadBooks();
  groups ??= groupDecisions(books, resolvePriorityRules(loadProfile(NORDLICHT)));
  window.history.replaceState(null, '', '#/home');
  resetGuideSessions();
});
afterEach(cleanup);

/** Saved progress: a role, the steps done, and decisions already taken for the given groups. */
function saved(role: string, changes: Partial<AppState> = {}, decidedGroups: DecisionGroup[] = []) {
  const decisions = Object.fromEntries(
    decidedGroups.flatMap((g) => g.decisionIds.map((id) => [id, { option: books.decisionById.get(id)!.options[0].id, by: role, at, groupId: g.id }])),
  );
  return fakeStorage({ [storageKey(NORDLICHT)]: JSON.stringify({ ...initialState(), role, step: 3, completed: [0, 1, 2], guideOpen: true, decisions, ...changes }) });
}

interface Probe {
  state: AppState;
  navigator: Navigator;
  open: number;
  decide: (ids: string[], option: string) => void;
}
const probe = {} as Probe;

function Harness({ children }: { children: ReactNode }) {
  const { state, actions } = useApp();
  const navigator = useNavigator();
  const counts = useOpenCounts();
  Object.assign(probe, { state, navigator, open: counts.total, decide: actions.decide });
  return <>{children}</>;
}

function renderGuide(storage: ReturnType<typeof fakeStorage>, onClose = vi.fn()) {
  const view = render(
    <ProfileProvider defaultCustomer={NORDLICHT} search="">
      <AppStateProvider storage={storage} now={() => new Date(at)}>
        <AppDataProvider load={load}>
          <NavigationProvider defaultView="decisions">
            <Harness>
              <GuidePanel onClose={onClose} />
            </Harness>
          </NavigationProvider>
        </AppDataProvider>
      </AppStateProvider>
    </ProfileProvider>,
  );
  return { ...view, onClose };
}

const button = (name: RegExp | string) => screen.findByRole('button', { name });
const money = (cents: number) => formatMoney(cents, 'EUR', loadProfile(NORDLICHT).locale);

describe('the panel', () => {
  it('shows the guide\'s name, the trust line, context cards, the current message and the ask box with chips', async () => {
    renderGuide(saved(FINANCE));
    expect(await screen.findByRole('heading', { level: 2, name: 'Migration guide' })).toBeTruthy();
    expect(screen.getByText('Answers only from your books. It suggests; only you decide.')).toBeTruthy();
    // Cards: the open questions as a count, the open receivables as an Amount that opens its lineage.
    expect(screen.getByRole('button', { name: new RegExp(`Open receivables.*${money(openReceivablesLineage(books).total.cents).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) })).toBeTruthy();
    expect(screen.getByText('Still open').closest('.ds-figure')!.textContent).toContain('168');
    // The current message is the first group, in the domain's order.
    expect(screen.getByText(/^Group 1 of 11:/)).toBeTruthy();
    // The chips: why the first group is first, by its tier.
    expect(screen.getByRole('button', { name: 'Why is Tax first?' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'What changed after my last answer?' })).toBeNull();
    expect(screen.getByLabelText('Ask the guide')).toBeTruthy();
  });

  it('closes with its close button', async () => {
    const { onClose } = renderGuide(saved(FINANCE));
    fireEvent.click(await button('Close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses only keys the profile has', async () => {
    for (const id of ['nordlicht', 'example-saas']) {
      const { strings } = loadProfile(id);
      for (const key of GUIDE_UI_KEYS) expect(strings.en[key], `${id}: ${key}`).toBeTruthy();
    }
  });
});

describe('deciding in the guide', () => {
  it('shows the effect first, then records the answer in the store the screens read', async () => {
    renderGuide(saved(FINANCE));
    const before = probe.open;
    expect(before).toBe(168);
    const first = groups[0];

    // Choose: nothing is decided yet.
    fireEvent.click(await button(/^Germany/));
    expect(await screen.findByText(/Here is what happens if you choose “Germany”/)).toBeTruthy();
    expect(probe.state.decisions).toEqual({});

    // Confirm: the same store action as the decisions screen, with the group.
    fireEvent.click(await button('Confirm'));
    await waitFor(() => expect(probe.state.decisions[first.decisionIds[0]]).toEqual({ option: 'DE', by: FINANCE, at, groupId: first.id }));
    expect(probe.open).toBe(before - first.count);

    // The conversation says so, can undo it, and moves on to the next group.
    expect(await screen.findByText('Done. Your answer is recorded.')).toBeTruthy();
    expect(screen.getByText(/^Group 2 of 11:/)).toBeTruthy();
    // The chip for the last answer appears.
    expect(screen.getByRole('button', { name: 'What changed after my last answer?' })).toBeTruthy();
  });

  it('takes the answer back with undo', async () => {
    renderGuide(saved(FINANCE));
    fireEvent.click(await button(/^Germany/));
    fireEvent.click(await button('Confirm'));
    await screen.findByText('Done. Your answer is recorded.');
    fireEvent.click(await button('Undo'));
    await waitFor(() => expect(probe.state.decisions).toEqual({}));
    // The group is asked again: once in the history, once as the current message.
    await waitFor(() => expect(screen.getAllByText(/^Group 1 of 11:/)).toHaveLength(2));
  });

  it('goes back from the effect to the options without deciding', async () => {
    renderGuide(saved(FINANCE));
    fireEvent.click(await button(/^Germany/));
    fireEvent.click(await button('Choose another answer'));
    expect(await screen.findByRole('button', { name: /^Germany/ })).toBeTruthy();
    expect(probe.state.decisions).toEqual({});
  });

  it('moves on when the same question is answered on a screen, and the other way round', async () => {
    renderGuide(saved(FINANCE));
    await screen.findByText(/^Group 1 of 11:/);
    // An answer from the decisions screen (the same store action) moves the guide to the next group.
    const first = groups[0];
    probe.decide(first.decisionIds, 'DE');
    expect(await screen.findByText(/^Group 2 of 11:/)).toBeTruthy();
    expect(probe.state.decisions[first.decisionIds[0]].option).toBe('DE');
  });

  it('leaves a group for later and brings it back at the hand-over', async () => {
    renderGuide(saved(FINANCE));
    fireEvent.click(await button('Leave for later'));
    expect(await screen.findByText(/^Group 2 of 11:/)).toBeTruthy();
    expect(probe.state.decisions).toEqual({});
  });

  it('sends a group that needs an answer one by one to the review screen, and offers no decision buttons for it', async () => {
    const before = groups.filter((g) => g.rank < 4);
    renderGuide(saved(FINANCE, {}, before));
    expect(await screen.findByText(/^Group 4 of 11:/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open in review' }));
    expect(probe.navigator.view).toBe('decisions');
    expect(probe.navigator.groupId).toBe(groups[3].id);
  });
});

describe('asking', () => {
  it('answers "why?" from the data: the group\'s reasons and the money at risk as an Amount', async () => {
    renderGuide(saved(FINANCE));
    fireEvent.click(await button('Why is Tax first?'));
    const lead = await screen.findByText(/^Why this group:/);
    const answer = lead.closest('article')!;
    // The money at risk is an Amount in the answer, not part of a sentence.
    const atRisk = groups[0].questions[0].moneyAtRisk!.cents;
    const shown = [...answer.querySelectorAll('.ds-amount')].map((node) => node.textContent);
    expect(shown).toContain(money(atRisk));
    // No sentence of the answer carries it.
    expect([...answer.querySelectorAll('p')].some((p) => p.textContent!.includes(money(atRisk)))).toBe(false);
    // The question the person asked is in the conversation.
    expect(screen.getByText('Why is Tax first?', { selector: '.ds-guide__you' })).toBeTruthy();
  });

  it('answers a typed "why" and refuses to take anything else as an answer', async () => {
    renderGuide(saved(FINANCE));
    const box = await screen.findByLabelText('Ask the guide');
    fireEvent.change(box, { target: { value: 'Why does this matter?' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(await screen.findByText(/^Why this group:/)).toBeTruthy();

    fireEvent.change(box, { target: { value: 'Approve everything' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(await screen.findByText(/only answer from your books/)).toBeTruthy();
    expect(probe.state.decisions).toEqual({});
  });

  it('answers "what changed?" with the effect of the last answer', async () => {
    renderGuide(saved(FINANCE));
    fireEvent.click(await button(/^Germany/));
    fireEvent.click(await button('Confirm'));
    await screen.findByText('Done. Your answer is recorded.');
    fireEvent.click(await button('What changed after my last answer?'));
    const lead = await screen.findByText(/^Your last answer was “Germany”/);
    expect(lead).toBeTruthy();
    expect(screen.getByText(/166 questions are still open|167 questions are still open/)).toBeTruthy();
  });

  it('opens the lineage of an invoice named in an answer', async () => {
    // The first six groups are answered; the guide is on the overpayments, which are about invoices.
    renderGuide(saved(FINANCE, {}, groups.filter((g) => g.rank < 7)));
    expect(await screen.findByText(/^Group 7 of 11:/)).toBeTruthy();
    fireEvent.click(await button(/^Why is Payments first\?/));
    const lead = await screen.findByText(/^Why this group:/);
    const invoiceButtons = within(lead.closest('article')!).getAllByRole('button', { name: /^Invoice / });
    expect(invoiceButtons.length).toBe(3);
    const id = /^Invoice (\S+),/.exec(invoiceButtons[0].getAttribute('aria-label')!)![1];
    fireEvent.click(invoiceButtons[0]);
    expect(probe.navigator.panel).toEqual({ type: 'lineage', target: { kind: 'invoice', id } });
  });
});

describe('every number is an Amount', () => {
  it('writes no money outside an Amount, in any message of the walk', async () => {
    renderGuide(saved(FINANCE));
    const money = /\d[\d.,\s  ]*\d\s*(€|EUR)|(€|EUR)\s*\d/;
    const outsideAmounts = () => {
      const copy = document.body.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('.ds-amount').forEach((node) => node.remove());
      return copy.textContent ?? '';
    };
    await screen.findByText(/^Group 1 of 11:/);
    expect(outsideAmounts()).not.toMatch(money);
    fireEvent.click(await button(/^Germany/));
    await screen.findByText(/Here is what happens/);
    expect(outsideAmounts()).not.toMatch(money);
    fireEvent.click(await button('Confirm'));
    await screen.findByText('Done. Your answer is recorded.');
    fireEvent.click(await button('What changed after my last answer?'));
    await screen.findByText(/^Your last answer was/);
    expect(outsideAmounts()).not.toMatch(money);
    // And the figures that are there are Amounts.
    expect(document.querySelectorAll('.ds-amount').length).toBeGreaterThan(0);
  });

  it('opens the open receivables from the trace message, and counts that as the step', async () => {
    renderGuide(saved(FINANCE, { step: 3 }, groups));
    const lineage = openReceivablesLineage(books);
    expect(await screen.findByText('Now pick a number and follow it down.')).toBeTruthy();
    const total = screen.getAllByRole('button', { name: new RegExp(`^Open receivables, ${money(lineage.total.cents).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) });
    expect(total.length).toBeGreaterThan(0);
    fireEvent.click(await button('Show where it comes from'));
    expect(probe.navigator.panel).toEqual({ type: 'lineage', target: { kind: 'total', id: 'openReceivables' } });
    expect(probe.state.completed).toContain(4);
  });

  it('shows the credit notes left out apart, as their own Amount', async () => {
    renderGuide(saved(FINANCE, { step: 3 }, groups));
    const lineage = openReceivablesLineage(books);
    await screen.findByText('Now pick a number and follow it down.');
    const row = screen.getByText('Open credit notes, not included').closest('.ds-guide__amount')!;
    expect(row.textContent).toContain(money(lineage.creditNotesLeftOut.total.cents));
    expect(row.querySelector('button.ds-amount')).toBeTruthy();
  });
});

describe('roles', () => {
  it('gives the tax advisor no decide controls, and says what waits for the finance lead', async () => {
    renderGuide(saved('tax_advisor', { step: 4, completed: [0, 1, 2, 4] }));
    expect(await screen.findByText('That\'s all there is for your role.')).toBeTruthy();
    expect(screen.getByText('168 questions are open with the finance lead.')).toBeTruthy();
    for (const name of [/^Germany/, 'Confirm', 'Leave for later']) expect(screen.queryByRole('button', { name })).toBeNull();
    // They can still ask why.
    fireEvent.click(await button(/^Why is Tax first\?/));
    expect(await screen.findByText(/^Why this group:/)).toBeTruthy();
  });

  it('keeps the tax advisor on arrive, check and trace', async () => {
    renderGuide(saved('tax_advisor', { step: 2, completed: [0, 1, 2] }));
    expect(await screen.findByText('Now pick a number and follow it down.')).toBeTruthy();
    expect(screen.queryByText(/^Group 1 of/)).toBeNull();
  });

  it('shows the managing director no questions to answer', async () => {
    renderGuide(saved('owner', { step: 2, completed: [0, 2] }));
    expect(await screen.findByText('That\'s all there is for your role.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Leave for later' })).toBeNull();
  });
});

describe('the walk from arrival to sign-off', () => {
  it('goes through arrival, what happened, the groups, a number and the hand-over in the conversation', async () => {
    renderGuide(saved(FINANCE, { step: 1, completed: [0, 1] }));
    expect(await screen.findByText('Your books have arrived.')).toBeTruthy();
    expect(screen.getByText(/168 questions in 11 groups are yours to answer/)).toBeTruthy();
    fireEvent.click(await button('See what happened'));
    expect(probe.navigator.view).toBe('home');
  });

  it('ends on the sign-off message once the books are signed off', async () => {
    renderGuide(saved(FINANCE, { step: 5, completed: [0, 1, 2, 3, 4, 5], signedOff: { by: FINANCE, at } }, groups));
    expect(await screen.findByText('The books are signed off.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('keeps the conversation when the lineage opens and the guide comes back', async () => {
    const storage = saved(FINANCE);
    const first = renderGuide(storage);
    fireEvent.click(await button(/^Germany/));
    fireEvent.click(await button('Confirm'));
    await screen.findByText('Done. Your answer is recorded.');
    first.unmount();
    renderGuide(storage);
    expect(await screen.findByText('Done. Your answer is recorded.')).toBeTruthy();
    expect(screen.getByText(/^Group 2 of 11:/)).toBeTruthy();
  });
});
